
create index worksheet_attempts_course_submitted
  on public.worksheet_attempts(course_id,submitted_at desc) where submitted_at is not null;

create function public.teacher_dashboard_activity() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if public.current_role() is distinct from 'teacher' then raise insufficient_privilege; end if;
 return (
  with assigned as materialized (
   select c.id,c.title,c.status from public.course_teachers t
   join public.courses c on c.id=t.course_id where t.teacher_id=auth.uid()
  ), sessions as (
   select c.id course,c.title,day.session_date,s.class_start,s.class_end,count(*) students
   from assigned c join public.enrollments e on e.course_id=c.id
   join public.profiles p on p.id=e.student_id and p.role='student' and p.is_active
   cross join lateral assessment_private.effective_course_schedule(e.student_id,c.id) s
   cross join lateral (
     select (statement_timestamp() at time zone 'Asia/Kolkata')::date + n as session_date
     from generate_series(0,7) n
   ) day
   where c.status='published' and s.cw=extract(dow from day.session_date)
    and s.class_start is not null and s.class_end is not null
    and day.session_date+s.class_end>statement_timestamp() at time zone 'Asia/Kolkata'
   group by c.id,c.title,day.session_date,s.class_start,s.class_end
   order by day.session_date,s.class_start,c.id,s.class_end limit 6
  ), submissions as (
   select a.id,c.id course,c.title course_title,v.title worksheet,d.name student_name,a.submitted_at,
    exists(select from public.section_attempts s join public.response_evaluations g on g.section_attempt_id=s.id
     where s.attempt_id=a.id and g.earned is null) pending
   from assigned c join public.worksheet_attempts a on a.course_id=c.id
   join public.enrollments e on e.course_id=c.id and e.student_id=a.student_id
   join assessment_private.student_directory d on d.id=a.student_id
   join public.worksheet_versions v on v.id=a.worksheet_version_id
   where a.submitted_at is not null order by a.submitted_at desc,a.id limit 6
  ), activity as (
   select i.course,i.title,i.happened_at,i.kind
   from (
    select l.course_id course,l.title,l.updated_at happened_at,'Lesson updated' kind
    from assigned c join public.lessons l on l.course_id=c.id
    union all
    select v.course_id,v.title,v.published_at,'Worksheet published'
    from assigned c join public.worksheet_versions v on v.course_id=c.id where v.published_at is not null
   ) i order by i.happened_at desc,i.course,i.title limit 6
  )
  select jsonb_build_object(
    'sessions',coalesce((select jsonb_agg(to_jsonb(s) order by s.session_date,s.class_start,s.course,s.class_end) from sessions s),'[]'),
    'submissions',coalesce((select jsonb_agg(to_jsonb(s) order by s.submitted_at desc,s.id) from submissions s),'[]'),
    'activity',coalesce((select jsonb_agg(to_jsonb(a) order by a.happened_at desc,a.course,a.title) from activity a),'[]')
  )
 );
end $$;

revoke all on function public.teacher_dashboard_activity() from public,anon;
grant execute on function public.teacher_dashboard_activity() to authenticated;
