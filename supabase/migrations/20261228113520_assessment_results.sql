-- The earlier draft's storage and composite FKs shipped in 20261228111536.
alter table public.worksheet_sections add column required boolean not null default true;
alter table public.section_questions add column retry_limit smallint check(retry_limit between 1 and 3);
alter table public.worksheet_attempts add column pass_threshold numeric(5,2) check(pass_threshold between 0 and 100);
-- No implicit retakes. A new published version has a distinct identity.
create unique index one_attempt_per_version on public.worksheet_attempts(student_id,worksheet_version_id);
create table public.response_trials(
 section_attempt_id uuid, question_version_id uuid, revision bigint not null,
 trial_number smallint not null check(trial_number between 1 and 3),
 answer jsonb not null, is_correct boolean not null, checked_at timestamptz not null default clock_timestamp(),
 primary key(section_attempt_id,question_version_id,trial_number),
 unique(section_attempt_id,question_version_id,revision),
 foreign key(section_attempt_id,question_version_id) references public.section_responses on delete restrict
);
create table public.response_evaluations(
 section_attempt_id uuid, question_version_id uuid, attempted boolean not null,
 possible numeric(7,2) not null check(possible>0), earned numeric(7,2) check(earned between 0 and possible),
 evaluator_id uuid references public.profiles, feedback text, evaluated_at timestamptz,
 primary key(section_attempt_id,question_version_id),
 foreign key(section_attempt_id,question_version_id) references public.section_responses on delete restrict
);
create index pending_marks on public.response_evaluations(section_attempt_id) where earned is null;
alter table public.response_trials enable row level security;
alter table public.response_evaluations enable row level security;
revoke all on public.response_trials,public.response_evaluations from public,anon,authenticated;

create function assessment_private.correct(kind public.question_type,answer jsonb,key_data jsonb)
returns boolean language plpgsql immutable set search_path='' as $$
declare k jsonb:=coalesce(key_data->'answer',key_data);
begin
 if kind in ('short_answer','long_answer','image_based') or k in ('{}','null','""') then return null; end if;
 if kind='multiple_select' then return answer @> k and k @> answer; end if;
 if kind='numerical' then return (answer#>>'{}')::numeric=(k#>>'{}')::numeric; end if;
 if kind in ('matching','fill_blank') then return btrim(answer#>>'{}')=btrim(k#>>'{}'); end if;
 return answer=k;
exception when invalid_text_representation or numeric_value_out_of_range then return null;
end $$;

-- All student mutations serialize with the existing autosave attempt row lock.
create function assessment_private.access_attempt(aid uuid) returns public.worksheet_attempts
language plpgsql set search_path='' as $$
declare a public.worksheet_attempts;
begin
 select t.* into a from public.worksheet_attempts t
 join public.worksheet_versions v on v.id=t.worksheet_version_id
 join public.worksheets w on w.id=v.worksheet_id join public.courses c on c.id=t.course_id
 where t.id=aid and t.student_id=auth.uid() and public.is_enrolled(c.id)
 and c.status='published' and w.status='published' and v.published_at<=clock_timestamp()
 and (w.module_id is null or exists(select from public.modules m where m.id=w.module_id and m.status='published'))
 for update of t;
 if not found then raise insufficient_privilege; end if;
 return a;
end $$;

create function assessment_private.protect_trial() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select from public.response_trials t join public.section_questions sq
 on sq.section_id=new.section_id and sq.question_version_id=t.question_version_id
 where t.section_attempt_id=new.section_attempt_id and t.question_version_id=new.question_version_id
 and (t.is_correct or t.trial_number>=sq.retry_limit)) then raise insufficient_privilege; end if;
 return new;
end $$;
create trigger protect_trial before update on public.section_responses for each row execute function assessment_private.protect_trial();

create function assessment_private.finish_section(sa public.section_attempts) returns void
language plpgsql set search_path='' as $$
begin
 if sa.submitted_at is not null then return; end if;
 if sa.locked_at is not null then raise insufficient_privilege; end if;
 insert into public.section_responses(section_attempt_id,section_id,worksheet_version_id,course_id,question_version_id)
 select sa.id,sa.section_id,sa.worksheet_version_id,sa.course_id,sq.question_version_id
 from public.section_questions sq where sq.section_id=sa.section_id on conflict do nothing;
 insert into public.response_evaluations(section_attempt_id,question_version_id,attempted,possible,earned)
 select sa.id,q.id,x.answered,w.marks,
 case when s.mode='mentor' then null when not x.answered then 0
 else case assessment_private.correct(q.question_type,r.answer,q.answer_key) when true then w.marks when false then 0 end end
 from public.section_responses r join public.question_versions q on q.id=r.question_version_id
 join public.worksheet_questions w on w.worksheet_version_id=r.worksheet_version_id and w.question_version_id=q.id
 join public.worksheet_sections s on s.id=r.section_id
 cross join lateral (select coalesce(r.answer not in ('null','""','[]') and btrim(r.answer#>>'{}')<>'',false) answered) x
 where r.section_attempt_id=sa.id;
 update public.section_attempts set submitted_at=clock_timestamp() where id=sa.id;
end $$;
create function public.assessment_action(aid uuid,op text,sid uuid default null,qid uuid default null,rev bigint default null)
returns void language plpgsql security definer set search_path='' as $$
declare a public.worksheet_attempts:=assessment_private.access_attempt(aid);
 s public.worksheet_sections; sa public.section_attempts; r public.section_responses;
 t timestamptz:=clock_timestamp(); cutoff timestamptz; n int; lim int; ok boolean; threshold numeric;
begin
 if a.submitted_at is not null then
  if op in ('final','submit','expire') then return; end if;
  raise insufficient_privilege;
 end if;
 select a.started_at+v.duration_minutes*interval '1 minute',coalesce(v.passing_percentage,c.passing_percentage,k.default_passing_percentage)
 into strict cutoff,threshold from public.worksheet_versions v join public.courses c on c.id=v.course_id
 cross join public.academy_settings k where v.id=a.worksheet_version_id;
 if op='final' then
  if not exists(select from public.section_attempts where attempt_id=aid and submitted_at is not null)
  or exists(select from public.worksheet_sections ws left join public.section_attempts st on st.section_id=ws.id and st.attempt_id=aid
   where ws.worksheet_version_id=a.worksheet_version_id and (ws.required or st.id is not null) and st.submitted_at is null)
  then raise exception 'Complete required and started sections first'; end if;
  update public.worksheet_attempts set submitted_at=t,pass_threshold=threshold where id=aid;
  return;
 end if;
 select * into s from public.worksheet_sections where id=sid and worksheet_version_id=a.worksheet_version_id;
 if not found then raise insufficient_privilege; end if;
 if op='enter' or cutoff<=t then
  insert into public.section_attempts(attempt_id,section_id,worksheet_version_id,course_id,started_at,deadline_at)
  values(aid,sid,a.worksheet_version_id,a.course_id,case when cutoff<=t then a.started_at else t end,
   least(cutoff,case when s.mode='grading' then t+s.ideal_seconds*interval '1 second' end))
  on conflict do nothing;
 end if;
 select * into sa from public.section_attempts where section_id=sid and attempt_id=aid for update;
 if not found or sa.locked_at is not null then raise insufficient_privilege; end if;
 if op='submit' or sa.deadline_at<=t or cutoff<=t then
  perform assessment_private.finish_section(sa); return;
 end if;
 if op in ('enter','expire') then return; end if;
 if op is distinct from 'check' or sa.submitted_at is not null then raise insufficient_privilege; end if;
 select * into r from public.section_responses where section_attempt_id=sa.id and question_version_id=qid;
 if not found or r.revision is distinct from rev or r.answer is null or r.answer in ('null','""','[]') then raise insufficient_privilege; end if;
 select sq.retry_limit,assessment_private.correct(q.question_type,r.answer,q.answer_key) into lim,ok
 from public.section_questions sq join public.question_versions q on q.id=sq.question_version_id
 where sq.section_id=sid and q.id=qid;
 if lim is null or ok is null or s.mode='mentor' then raise insufficient_privilege; end if;
 if exists(select from public.response_trials where section_attempt_id=sa.id and question_version_id=qid and revision=rev) then return; end if;
 select count(*),case when bool_or(is_correct) then 0 else lim end into n,lim
 from public.response_trials where section_attempt_id=sa.id and question_version_id=qid;
 if n>=lim then raise insufficient_privilege; end if;
 insert into public.response_trials(section_attempt_id,question_version_id,revision,trial_number,answer,is_correct)
 values(sa.id,qid,rev,n+1,r.answer,ok);
end $$;
create function assessment_private.read_sheet(aid uuid) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare a public.worksheet_attempts := assessment_private.access_attempt(aid);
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
 where sq.section_id=s.id and sa.started_at is not null),'[]')) order by s.position)
 from public.worksheet_sections s left join public.section_attempts sa on sa.section_id=s.id and sa.attempt_id=a.id
 where s.worksheet_version_id=v.id),'[]')) from public.worksheet_versions v where v.id=a.worksheet_version_id);
end $$;

create or replace function public.student_course_worksheets(target_course uuid)
returns table (version_id uuid, title text, attempt_id uuid, started_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select v.id, v.title, a.id, a.started_at
  from public.worksheet_versions v
  join public.worksheets w on w.id = v.worksheet_id and w.course_id = v.course_id
  join public.courses c on c.id = w.course_id
  join public.enrollments e on e.course_id = c.id and e.student_id = auth.uid()
  join public.profiles p on p.id = auth.uid() and p.role = 'student' and p.is_active
  left join public.worksheet_attempts a on a.worksheet_version_id = v.id and a.student_id = p.id
  where c.id = target_course and c.status = 'published' and w.status = 'published'
    and v.published_at is not null
    and (w.module_id is null or exists (select 1 from public.modules m where m.id = w.module_id and m.course_id = c.id and m.status = 'published'))
    and (a.id is not null or v.version = (select max(v2.version) from public.worksheet_versions v2 where v2.worksheet_id = w.id and v2.published_at is not null))
  order by v.title, v.id;
$$;
revoke all on function public.student_course_worksheets(uuid) from public, anon;
grant execute on function public.student_course_worksheets(uuid) to authenticated;
create function public.assessment_state(aid uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare a public.worksheet_attempts:=assessment_private.access_attempt(aid); doc jsonb; st public.section_attempts;
begin
 if a.submitted_at is null then
  for st in select * from public.section_attempts where attempt_id=aid and submitted_at is null
   and locked_at is null and deadline_at<=clock_timestamp() loop
   perform assessment_private.finish_section(st);
  end loop;
 end if;
 doc:=assessment_private.read_sheet(aid);
 return doc || jsonb_build_object('now',clock_timestamp(),'finished',a.submitted_at,'threshold',a.pass_threshold,
 'timing',(select jsonb_object_agg(s.id,jsonb_build_object('mode',s.mode,'ideal',s.ideal_seconds,'required',s.required,
 'start',sa.started_at,'end',sa.submitted_at,'deadline',sa.deadline_at,'blocked',sa.locked_at is not null,
 'items',coalesce((select jsonb_agg(jsonb_build_object('earned',e.earned,'possible',e.possible,'attempted',e.attempted))
 from public.response_evaluations e where e.section_attempt_id=sa.id),'[]'),
 'trials',(select jsonb_object_agg(sq.question_version_id,jsonb_build_object('limit',sq.retry_limit,'count',x.n,'correct',x.ok))
 from public.section_questions sq cross join lateral (select count(*) n,bool_or(t.is_correct) ok from public.response_trials t
 where t.section_attempt_id=sa.id and t.question_version_id=sq.question_version_id) x
 where sq.section_id=s.id and sq.retry_limit is not null)))
 from public.worksheet_sections s left join public.section_attempts sa on sa.section_id=s.id and sa.attempt_id=aid
 where s.worksheet_version_id=a.worksheet_version_id));
end $$;
revoke all on function public.assessment_state(uuid),public.assessment_action(uuid,text,uuid,uuid,bigint) from public,anon;
grant execute on function public.assessment_state(uuid),public.assessment_action(uuid,text,uuid,uuid,bigint) to authenticated;

-- Keep the previous read API, but never reveal prompts before entry.
create or replace function public.load_worksheet_answers(aid uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 perform assessment_private.owned(aid);
 return assessment_private.read_sheet(aid);
end $$;
