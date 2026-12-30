-- Purpose: restrict academic management to administrators while retaining all identities,
-- teacher assignments, academic records, and existing function signatures.
-- Rollback: deploy a reviewed migration restoring the definitions and grants in
-- 202612160001_phase_1_foundation.sql, 20261229103216_teacher_course_access.sql,
-- and 20261229104438_teacher_dashboard_activity.sql, including their policies.
-- No records are deleted or rewritten by this migration.
create or replace function public.is_course_teacher(target_course uuid) returns boolean
language sql stable security invoker set search_path = '' as $$ select false $$;

-- A separate policy previously let teachers read academy-wide announcements,
-- independently of course membership. Assignment relationships remain intact.
drop policy if exists teacher_reads_announcements on public.announcements;
drop policy if exists "admins and assigned teachers read assignments" on public.course_teachers;
create policy "admins read teacher assignments" on public.course_teachers
  for select to authenticated using (public.current_role() = 'admin');

revoke execute on function public.teacher_students(uuid,text,uuid),
 public.teacher_dashboard_activity(),public.update_teacher_name(text) from public,anon,authenticated;

create or replace function public.admin_evaluation_queue(target_course uuid, include_graded boolean)
returns table(section uuid,question uuid,student_name text,worksheet text,prompt text,
  answer jsonb,possible numeric,earned numeric,feedback text,submitted timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if public.current_role() is distinct from 'admin'
    then raise insufficient_privilege; end if;
  if target_course is not null then
    if public.current_role() is distinct from 'admin' and public.is_course_teacher(target_course) is not true then raise insufficient_privilege; end if;
  end if;
  return query
    select s.id,q.id,coalesce(d.name,case when public.current_role()='admin' then d.email end,'Student name unavailable'),v.title,q.prompt,r.answer,e.possible,e.earned,e.feedback,a.submitted_at
    from public.response_evaluations e
    join public.section_responses r using(section_attempt_id,question_version_id)
    join public.section_attempts s on s.id=e.section_attempt_id
    join public.worksheet_attempts a on a.id=s.attempt_id
    join public.worksheet_versions v on v.id=a.worksheet_version_id
    join public.question_versions q on q.id=e.question_version_id
    join assessment_private.student_directory d on d.id=a.student_id
    where a.submitted_at is not null and (target_course is null or a.course_id=target_course)
      and (public.current_role()='admin' or (public.is_course_teacher(a.course_id) and exists(
        select from public.enrollments en where en.course_id=a.course_id and en.student_id=a.student_id)))
      and (e.earned is null or (include_graded and e.evaluator_id is not null))
    order by a.submitted_at desc,s.id,q.id;
end $$;
