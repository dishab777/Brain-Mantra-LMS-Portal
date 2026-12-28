-- Only one in-progress attempt per student and published worksheet version.
-- This index intentionally fails if existing duplicates need reconciliation.
create unique index worksheet_attempts_one_open_per_student
  on public.worksheet_attempts (student_id, worksheet_version_id)
  where submitted_at is null;

create function public.start_or_resume_worksheet(target_version uuid)
returns table (attempt_id uuid, started_at timestamptz, submitted_at timestamptz, worksheet_title text)
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  current_student uuid := auth.uid();
  target_course uuid;
  target_title text;
begin
  if current_student is null or not exists (
    select 1 from public.profiles p where p.id = current_student and p.role = 'student' and p.is_active
  ) then raise exception 'Worksheet unavailable' using errcode = '42501'; end if;

  select w.course_id, v.title into target_course, target_title
    from public.worksheet_versions v
    join public.worksheets w on w.id = v.worksheet_id and w.course_id = v.course_id
    join public.courses c on c.id = w.course_id
    join public.enrollments e on e.course_id = c.id and e.student_id = current_student
    where v.id = target_version and v.published_at is not null
      and w.status = 'published' and c.status = 'published'
      and (w.module_id is null or exists (
        select 1 from public.modules m where m.id = w.module_id and m.course_id = c.id and m.status = 'published'
      ));
  if target_course is null then raise exception 'Worksheet unavailable' using errcode = '42501'; end if;

  insert into public.worksheet_attempts (student_id, worksheet_version_id, course_id)
    values (current_student, target_version, target_course)
    on conflict (student_id, worksheet_version_id) where submitted_at is null do nothing;
  return query select a.id, a.started_at, a.submitted_at, target_title
    from public.worksheet_attempts a
    where a.student_id = current_student and a.worksheet_version_id = target_version and a.submitted_at is null;
end; $$;
revoke all on function public.start_or_resume_worksheet(uuid) from public, anon;
grant execute on function public.start_or_resume_worksheet(uuid) to authenticated;

-- This view of available worksheets never returns question data or answer keys.
create function public.student_course_worksheets(target_course uuid)
returns table (version_id uuid, title text, attempt_id uuid, started_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select v.id, v.title, a.id, a.started_at
  from public.worksheet_versions v
  join public.worksheets w on w.id = v.worksheet_id and w.course_id = v.course_id
  join public.courses c on c.id = w.course_id
  join public.enrollments e on e.course_id = c.id and e.student_id = auth.uid()
  join public.profiles p on p.id = auth.uid() and p.role = 'student' and p.is_active
  left join public.worksheet_attempts a on a.worksheet_version_id = v.id and a.student_id = p.id and a.submitted_at is null
  where c.id = target_course and c.status = 'published' and w.status = 'published'
    and v.published_at is not null
    and (w.module_id is null or exists (select 1 from public.modules m where m.id = w.module_id and m.course_id = c.id and m.status = 'published'))
    and v.version = (select max(v2.version) from public.worksheet_versions v2 where v2.worksheet_id = w.id and v2.published_at is not null)
  order by v.title, v.id;
$$;
revoke all on function public.student_course_worksheets(uuid) from public, anon;
grant execute on function public.student_course_worksheets(uuid) to authenticated;
