create function public.admin_course_progress(target_course uuid, target_student uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if public.current_role() is distinct from 'admin' then raise insufficient_privilege; end if;
 if not exists(select from public.profiles where id=target_student and role='student') then return null; end if;
 return (
 with published_lessons as (
   select l.id from public.lessons l join public.modules m on m.id=l.module_id
   where l.course_id=target_course and l.status='published' and m.status='published'
 ), history as (
   select a.id,a.started_at,a.submitted_at,a.pass_threshold,v.title,v.version,v.worksheet_id,
     marks.earned, marks.possible, marks.pending
   from public.worksheet_attempts a join public.worksheet_versions v on v.id=a.worksheet_version_id
   cross join lateral (
     select sum(e.earned) earned,sum(e.possible) possible,count(*) filter(where e.earned is null) pending
     from public.section_attempts s join public.response_evaluations e on e.section_attempt_id=s.id
     where s.attempt_id=a.id
   ) marks where a.student_id=target_student and a.course_id=target_course
 ), published_work as (
   select w.id from public.worksheets w left join public.modules m on m.id=w.module_id
   where w.course_id=target_course and w.status='published' and (m.id is null or m.status='published')
     and exists(select from public.worksheet_versions v where v.worksheet_id=w.id and v.published_at<=now())
 ), rollup as (
   select (select count(*) from published_lessons) lessons_total,
   (select count(*) from published_lessons l join public.lesson_completions c on c.lesson_id=l.id
    where c.student_id=target_student) lessons_completed,
   (select count(*) from published_work) worksheets_total,
   (select count(*) from published_work w where exists(
     select from history h where h.worksheet_id=w.id and h.submitted_at is not null and h.pending=0)) worksheets_completed,
   (select count(*) from history) attempts,
   (select max(greatest(started_at,submitted_at)) from history) last_attempt
 ), attendance as (
   select starts_at,status from public.attendance where student_id=target_student and course_id=target_course
 )
 select to_jsonb(rollup) || jsonb_build_object(
 'cw',(select cw from assessment_private.effective_course_schedule(target_student,target_course)),
 'present',(select count(*) from attendance where status='present'),
 'absent',(select count(*) from attendance where status='absent'),
 'history',coalesce((select jsonb_agg(to_jsonb(h) order by h.started_at desc) from history h),'[]'),
 'attendance',coalesce((select jsonb_agg(to_jsonb(a) order by a.starts_at desc) from attendance a),'[]'))
 from rollup
 );
end $$;
revoke all on function public.admin_course_progress(uuid,uuid) from public,anon;
grant execute on function public.admin_course_progress(uuid,uuid) to authenticated;
