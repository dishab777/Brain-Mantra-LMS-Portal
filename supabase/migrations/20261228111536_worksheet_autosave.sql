alter table public.worksheet_attempts
  add constraint worksheet_attempts_version_scope_key unique (id, worksheet_version_id, course_id);

create table public.worksheet_sections (
  id uuid primary key default gen_random_uuid(),
  worksheet_version_id uuid not null, course_id uuid not null,
  title text not null check (char_length(title) between 1 and 160),
  position integer not null check (position >= 0),
  mode text not null check (mode in ('practice', 'grading', 'mentor')),
  presentation text not null check (presentation in ('single', 'ten', 'table')),
  ideal_seconds integer check (ideal_seconds > 0),
  unique (worksheet_version_id, position), unique (id, worksheet_version_id, course_id),
  foreign key (worksheet_version_id, course_id) references public.worksheet_versions(id, course_id) on delete restrict,
  check (mode <> 'grading' or ideal_seconds is not null)
);

create table public.section_questions (
  section_id uuid not null, worksheet_version_id uuid not null, course_id uuid not null,
  question_version_id uuid not null, position integer not null check (position >= 0),
  primary key (section_id, question_version_id), unique (section_id, position),
  unique (section_id, question_version_id, worksheet_version_id, course_id),
  foreign key (section_id, worksheet_version_id, course_id) references public.worksheet_sections(id, worksheet_version_id, course_id) on delete restrict,
  foreign key (worksheet_version_id, question_version_id) references public.worksheet_questions(worksheet_version_id, question_version_id) on delete restrict
);

create table public.section_attempts (
  id uuid primary key default gen_random_uuid(), attempt_id uuid not null,
  section_id uuid not null, worksheet_version_id uuid not null, course_id uuid not null,
  started_at timestamptz, deadline_at timestamptz, submitted_at timestamptz,
  unique (attempt_id, section_id), unique (id, section_id, worksheet_version_id, course_id),
  foreign key (attempt_id, worksheet_version_id, course_id) references public.worksheet_attempts(id, worksheet_version_id, course_id) on delete restrict,
  foreign key (section_id, worksheet_version_id, course_id) references public.worksheet_sections(id, worksheet_version_id, course_id) on delete restrict,
  check (deadline_at is null or (started_at is not null and deadline_at > started_at)),
  check (submitted_at is null or (started_at is not null and submitted_at >= started_at))
);

create table public.section_responses (
  section_attempt_id uuid not null, section_id uuid not null, worksheet_version_id uuid not null, course_id uuid not null,
  question_version_id uuid not null, answer jsonb, revision bigint not null default 0 check (revision >= 0),
  updated_at timestamptz not null default now(),
  primary key (section_attempt_id, question_version_id),
  foreign key (section_attempt_id, section_id, worksheet_version_id, course_id) references public.section_attempts(id, section_id, worksheet_version_id, course_id) on delete restrict,
  foreign key (section_id, question_version_id, worksheet_version_id, course_id) references public.section_questions(section_id, question_version_id, worksheet_version_id, course_id) on delete restrict
);

create index worksheet_attempts_student_started_idx on public.worksheet_attempts(student_id, started_at desc);
create index section_attempts_attempt_idx on public.section_attempts(attempt_id);
create index section_questions_version_idx on public.section_questions(worksheet_version_id, question_version_id);

-- A published version's structure cannot be edited after publication.
create trigger worksheet_sections_immutable before insert or update or delete on public.worksheet_sections for each row execute function public.guard_published_worksheet_question();
create trigger section_questions_immutable before insert or update or delete on public.section_questions for each row execute function public.guard_published_worksheet_question();

alter table public.worksheet_sections enable row level security;
alter table public.section_questions enable row level security;
alter table public.section_attempts enable row level security;
alter table public.section_responses enable row level security;

-- No direct access. Responses inherit ownership from the composite attempt link.
revoke all on public.worksheet_sections, public.section_questions, public.section_attempts,
 public.section_responses from public, anon, authenticated;
alter table public.section_attempts add column locked_at timestamptz;
create schema assessment_private;
revoke all on schema assessment_private from public, anon, authenticated;

create function assessment_private.owned(aid uuid) returns public.worksheet_attempts
language plpgsql set search_path='' as $$
declare a public.worksheet_attempts;
begin
 select t.* into a from public.worksheet_attempts t
 join public.worksheet_versions v on v.id=t.worksheet_version_id
 where t.id=aid and t.student_id=auth.uid() and t.submitted_at is null
 and v.published_at<=clock_timestamp()
 and exists (select from public.student_course_worksheets(t.course_id) x where x.attempt_id=t.id)
 for update of t;
 if not found then raise exception 'Unavailable' using errcode='42501'; end if;
 return a;
end $$;

create function public.load_worksheet_answers(aid uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare a public.worksheet_attempts := assessment_private.owned(aid);
begin
 return (select jsonb_build_object('instructions',v.instructions,'sections',coalesce((
 select jsonb_agg(jsonb_build_object('id',s.id,'title',s.title,
 'locked', sa.locked_at is not null or sa.submitted_at is not null
 or coalesce(sa.deadline_at<=clock_timestamp(),s.mode='grading')
 or coalesce(a.started_at+v.duration_minutes*interval '1 minute'<=clock_timestamp(),false),
 'questions',coalesce((
 select jsonb_agg(jsonb_build_object('id',q.id,'prompt',q.prompt,'type',q.question_type,
 'options',case when q.question_type in ('multiple_choice','multiple_select','matching','image_based')
 then (select coalesce(jsonb_agg(o.value order by o.n),'[]') from
 jsonb_array_elements(case when jsonb_typeof(q.options)='array' then q.options else '[]' end)
 with ordinality o(value,n) where jsonb_typeof(o.value)='string') else '[]' end,
 'answer',r.answer,'revision',coalesce(r.revision,0)) order by sq.position)
 from public.section_questions sq join public.question_versions q on q.id=sq.question_version_id
 left join public.section_responses r on r.section_attempt_id=sa.id and r.question_version_id=q.id
 where sq.section_id=s.id),'[]')) order by s.position)
 from public.worksheet_sections s left join public.section_attempts sa on sa.section_id=s.id and sa.attempt_id=a.id
 where s.worksheet_version_id=v.id),'[]')) from public.worksheet_versions v where v.id=a.worksheet_version_id);
end $$;

create function public.save_worksheet_answer(aid uuid,sid uuid,qid uuid,expected bigint,val jsonb)
returns bigint language plpgsql security definer set search_path='' as $$
declare
 a public.worksheet_attempts := assessment_private.owned(aid);
 sa public.section_attempts;
 q public.question_versions;
 r public.section_responses;
 kind text;
 limit_minutes int;
begin
 select s.mode,v.duration_minutes into kind,limit_minutes
 from public.worksheet_sections s join public.worksheet_versions v on v.id=s.worksheet_version_id
 join public.section_questions sq on sq.section_id=s.id
 where s.id=sid and v.id=a.worksheet_version_id and sq.question_version_id=qid;
 if not found then raise exception 'Unavailable' using errcode='42501'; end if;
 select * into strict q from public.question_versions where id=qid;
 if expected is null or expected<0 or val is null or octet_length(val::text)>16000 or
 not coalesce(case
 when val='null'::jsonb or val='""'::jsonb then true
 when q.question_type='multiple_select' then jsonb_typeof(val)='array' and q.options @> val
 and jsonb_array_length(val)<=100 and not exists(select from jsonb_array_elements(val) e where jsonb_typeof(e)<>'string')
 when q.question_type='multiple_choice' then jsonb_typeof(val)='string' and q.options ? (val#>>'{}')
 when q.question_type='true_false' then jsonb_typeof(val)='boolean'
 when q.question_type='numerical' then jsonb_typeof(val)='string' and (val#>>'{}') ~ '^[+-]?([0-9]+([.][0-9]*)?|[.][0-9]+)$'
 else jsonb_typeof(val)='string' end,false)
 then raise exception 'Invalid response' using errcode='22023'; end if;
 insert into public.section_attempts(attempt_id,section_id,worksheet_version_id,course_id,started_at)
 values(a.id,sid,a.worksheet_version_id,a.course_id,clock_timestamp()) on conflict do nothing;
 select * into strict sa from public.section_attempts where attempt_id=aid and section_id=sid for update;
 if sa.submitted_at is not null or sa.locked_at is not null or sa.deadline_at<=clock_timestamp()
 or (kind='grading' and (sa.deadline_at is null or sa.started_at>clock_timestamp()))
 or a.started_at+limit_minutes*interval '1 minute'<=clock_timestamp()
 then raise exception 'Closed' using errcode='42501'; end if;
 select * into r from public.section_responses where section_attempt_id=sa.id and question_version_id=qid;
 if r.revision=expected+1 and r.answer=val then return r.revision; end if;
 if coalesce(r.revision,0)<>expected then raise exception 'Revision conflict' using errcode='P0001'; end if;
 insert into public.section_responses(section_attempt_id,section_id,worksheet_version_id,course_id,question_version_id,answer,revision,updated_at)
 values(sa.id,sid,a.worksheet_version_id,a.course_id,qid,val,expected+1,clock_timestamp())
 on conflict(section_attempt_id,question_version_id) do update set answer=excluded.answer,
 revision=excluded.revision,updated_at=excluded.updated_at;
 return expected+1;
end $$;
revoke all on function public.load_worksheet_answers(uuid),public.save_worksheet_answer(uuid,uuid,uuid,bigint,jsonb) from public,anon;
grant execute on function public.load_worksheet_answers(uuid),public.save_worksheet_answer(uuid,uuid,uuid,bigint,jsonb) to authenticated;
