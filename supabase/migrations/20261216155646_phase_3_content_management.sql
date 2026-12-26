create type public.content_status as enum ('draft', 'published', 'archived');
create type public.question_type as enum ('multiple_choice', 'multiple_select', 'true_false', 'fill_blank', 'numerical', 'short_answer', 'long_answer', 'matching', 'image_based');

create table public.modules (
  id uuid primary key default gen_random_uuid(), course_id uuid not null references public.courses(id) on delete restrict,
  title text not null, description text, position integer not null check (position >= 0), status public.content_status not null default 'draft', created_by uuid references public.profiles(id) on delete set null, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(course_id, position), unique(id, course_id)
);
create table public.lessons (
  id uuid primary key default gen_random_uuid(), course_id uuid not null, module_id uuid not null,
  title text not null, body text not null default '', position integer not null check (position >= 0), status public.content_status not null default 'draft', created_by uuid references public.profiles(id) on delete set null, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(module_id, position), unique(id, course_id), foreign key (module_id, course_id) references public.modules(id, course_id) on delete restrict
);
create table public.resources (
  id uuid primary key default gen_random_uuid(), course_id uuid not null references public.courses(id) on delete restrict, lesson_id uuid,
  storage_path text not null unique, file_name text not null, mime_type text not null check (mime_type in ('application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','text/csv','image/jpeg','image/png')),
  byte_size bigint not null check (byte_size > 0 and byte_size <= 52428800), created_by uuid references public.profiles(id) on delete set null, created_at timestamptz not null default now(), foreign key (lesson_id, course_id) references public.lessons(id, course_id) on delete restrict
);
create table public.questions (
  id uuid primary key default gen_random_uuid(), course_id uuid not null references public.courses(id) on delete restrict, module_id uuid,
  status public.content_status not null default 'draft', created_by uuid references public.profiles(id) on delete set null, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(id, course_id), foreign key (module_id, course_id) references public.modules(id, course_id) on delete restrict
);
create table public.worksheets (
  id uuid primary key default gen_random_uuid(), course_id uuid not null references public.courses(id) on delete restrict, module_id uuid,
  title text not null, status public.content_status not null default 'draft', created_by uuid references public.profiles(id) on delete set null, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(id, course_id), foreign key (module_id, course_id) references public.modules(id, course_id) on delete restrict
);
-- Question revisions are append-only, so published versions retain their exact content and key.
create table public.question_versions (
  id uuid primary key default gen_random_uuid(), question_id uuid not null, course_id uuid not null, version integer not null check (version > 0),
  question_type public.question_type not null, prompt text not null, options jsonb not null default '[]'::jsonb, answer_key jsonb not null default '{}'::jsonb, explanation text, marks numeric(7,2) not null default 1 check (marks > 0), difficulty smallint check (difficulty between 1 and 5), created_at timestamptz not null default now(),
  unique(question_id, version), unique(id, course_id), foreign key (question_id, course_id) references public.questions(id, course_id) on delete restrict
);
create table public.worksheet_versions (
  id uuid primary key default gen_random_uuid(), worksheet_id uuid not null, course_id uuid not null, version integer not null check (version > 0),
  title text not null, instructions text, duration_minutes integer check (duration_minutes > 0), passing_percentage numeric(5,2) check (passing_percentage between 0 and 100), published_at timestamptz,
  unique(worksheet_id, version), unique(id, course_id), foreign key (worksheet_id, course_id) references public.worksheets(id, course_id) on delete restrict
);
create table public.worksheet_questions (
  worksheet_version_id uuid not null, question_version_id uuid not null, course_id uuid not null, position integer not null check (position >= 0), marks numeric(7,2) not null check (marks > 0), primary key (worksheet_version_id, question_version_id), unique(worksheet_version_id, position),
  foreign key (worksheet_version_id, course_id) references public.worksheet_versions(id, course_id) on delete restrict,
  foreign key (question_version_id, course_id) references public.question_versions(id, course_id) on delete restrict
);
create table public.worksheet_attempts (
  id uuid primary key default gen_random_uuid(), worksheet_version_id uuid not null, course_id uuid not null, student_id uuid not null references public.profiles(id) on delete restrict,
  started_at timestamptz not null default now(), submitted_at timestamptz,
  foreign key (worksheet_version_id, course_id) references public.worksheet_versions(id, course_id) on delete restrict
);
create function public.guard_worksheet_attempt() returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'DELETE' then raise exception 'Worksheet attempts cannot be deleted'; end if;
  if tg_op = 'UPDATE' then
    if old.submitted_at is not null then raise exception 'Submitted attempts are immutable'; end if;
    if (old.id, old.student_id, old.course_id, old.worksheet_version_id, old.started_at) is distinct from (new.id, new.student_id, new.course_id, new.worksheet_version_id, new.started_at) then
      raise exception 'Attempt identity and assessment version are immutable';
    end if;
  end if;
  if tg_op = 'INSERT' and not exists (select 1 from public.worksheet_versions where id = new.worksheet_version_id and course_id = new.course_id and published_at is not null) then
    raise exception 'Attempts require a published worksheet version';
  end if;
  return new;
end; $$;
create trigger worksheet_attempt_guard before insert or update or delete on public.worksheet_attempts for each row execute function public.guard_worksheet_attempt();
create function public.guard_question_version() returns trigger language plpgsql set search_path = public as $$ begin raise exception 'Question versions are immutable'; end; $$;
create trigger question_version_immutable before update or delete on public.question_versions for each row execute function public.guard_question_version();
create function public.guard_published_worksheet_version() returns trigger language plpgsql set search_path = public as $$ begin if old.published_at is not null then raise exception 'Published worksheet versions are immutable'; end if; if tg_op = 'DELETE' then return old; end if; return new; end; $$;
create trigger worksheet_version_immutable before update or delete on public.worksheet_versions for each row execute function public.guard_published_worksheet_version();
create function public.guard_published_worksheet_question() returns trigger language plpgsql set search_path = public as $$
declare old_published timestamptz; new_published timestamptz;
begin
  -- Serialize edits against publishing, including concurrent transactions.
  if tg_op <> 'INSERT' then
    select published_at into old_published from public.worksheet_versions where id = old.worksheet_version_id for update;
    if old_published is not null then raise exception 'Published worksheet content is immutable'; end if;
  end if;
  if tg_op <> 'DELETE' then
    select published_at into new_published from public.worksheet_versions where id = new.worksheet_version_id for update;
    if new_published is not null then raise exception 'Published worksheet content is immutable'; end if;
  end if;
  if tg_op = 'DELETE' then return old; end if; return new;
end; $$;
create trigger worksheet_question_immutable before insert or update or delete on public.worksheet_questions for each row execute function public.guard_published_worksheet_question();
create index modules_course_position_idx on public.modules(course_id, position); create index lessons_module_position_idx on public.lessons(module_id, position); create index questions_course_status_idx on public.questions(course_id, status); create index worksheets_course_status_idx on public.worksheets(course_id, status);
create trigger modules_updated_at before update on public.modules for each row execute function public.set_updated_at(); create trigger lessons_updated_at before update on public.lessons for each row execute function public.set_updated_at(); create trigger questions_updated_at before update on public.questions for each row execute function public.set_updated_at(); create trigger worksheets_updated_at before update on public.worksheets for each row execute function public.set_updated_at();
alter table public.modules enable row level security; alter table public.lessons enable row level security; alter table public.resources enable row level security; alter table public.questions enable row level security; alter table public.worksheets enable row level security; alter table public.question_versions enable row level security; alter table public.worksheet_versions enable row level security; alter table public.worksheet_questions enable row level security; alter table public.worksheet_attempts enable row level security;
create policy "course members read published modules" on public.modules for select to authenticated using (public.current_role() = 'admin' or public.is_course_teacher(course_id) or (status = 'published' and public.is_enrolled(course_id) and exists (select 1 from public.courses c where c.id = modules.course_id and c.status = 'published')));
create policy "admins and teachers manage modules" on public.modules for all to authenticated using (public.current_role() = 'admin' or public.is_course_teacher(course_id)) with check (public.current_role() = 'admin' or public.is_course_teacher(course_id));
create policy "course members read published lessons" on public.lessons for select to authenticated using (exists (select 1 from public.modules m where m.id = lessons.module_id and (public.current_role() = 'admin' or public.is_course_teacher(m.course_id) or (m.status = 'published' and lessons.status = 'published' and public.is_enrolled(m.course_id)))));
create policy "course authors manage lessons" on public.lessons for all to authenticated using (exists (select 1 from public.modules m where m.id = module_id and (public.current_role() = 'admin' or public.is_course_teacher(m.course_id)))) with check (exists (select 1 from public.modules m where m.id = module_id and (public.current_role() = 'admin' or public.is_course_teacher(m.course_id))));
create policy "course members read lesson resources" on public.resources for select to authenticated using (public.current_role() = 'admin' or public.is_course_teacher(course_id) or (lesson_id is not null and public.is_enrolled(course_id) and exists (select 1 from public.lessons l join public.modules m on m.id = l.module_id where l.id = resources.lesson_id and m.course_id = resources.course_id and l.status = 'published' and m.status = 'published')));
create policy "course authors manage resources" on public.resources for all to authenticated using (public.current_role() = 'admin' or public.is_course_teacher(course_id)) with check (public.current_role() = 'admin' or public.is_course_teacher(course_id));
create policy "authors manage questions" on public.questions for all to authenticated using (public.current_role() = 'admin' or public.is_course_teacher(course_id)) with check (public.current_role() = 'admin' or public.is_course_teacher(course_id));
create policy "authors manage worksheets" on public.worksheets for all to authenticated using (public.current_role() = 'admin' or public.is_course_teacher(course_id)) with check (public.current_role() = 'admin' or public.is_course_teacher(course_id));
create policy "authors manage question versions" on public.question_versions for all to authenticated using (public.current_role() = 'admin' or public.is_course_teacher(course_id)) with check (public.current_role() = 'admin' or public.is_course_teacher(course_id));
create policy "authors manage worksheet versions" on public.worksheet_versions for all to authenticated using (public.current_role() = 'admin' or public.is_course_teacher(course_id)) with check (public.current_role() = 'admin' or public.is_course_teacher(course_id));
create policy "authors manage worksheet questions" on public.worksheet_questions for all to authenticated using (public.current_role() = 'admin' or public.is_course_teacher(course_id)) with check (public.current_role() = 'admin' or public.is_course_teacher(course_id));
-- Attempts are intentionally inaccessible until the submission RPCs and their RLS policies are ready.
