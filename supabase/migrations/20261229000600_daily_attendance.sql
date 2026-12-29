create function public.admin_save_course_hours(target uuid, expected uuid[], selected uuid[], weekdays jsonb, hours jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare entry record; starts time; ends time;
begin
 if public.current_role() is distinct from 'admin' then raise insufficient_privilege; end if;
 if jsonb_typeof(hours) is distinct from 'object' then raise exception 'Invalid class hours'; end if;
 perform public.admin_save_student_assignments(target,expected,selected,weekdays);
 for entry in select * from jsonb_each(hours) loop
  if not coalesce(entry.key::uuid=any(selected),false) or jsonb_typeof(entry.value) is distinct from 'object'
  then raise exception 'Invalid schedule'; end if;
  starts:=nullif(entry.value->>'start','')::time;
  ends:=nullif(entry.value->>'end','')::time;
  if (starts is null)<>(ends is null) or starts>=ends then raise exception 'Invalid class hours'; end if;
  insert into public.course_student_schedule(course_id,student_id,class_start,class_end)
  values(entry.key::uuid,target,starts,ends)
  on conflict(course_id,student_id) do update set class_start=excluded.class_start,class_end=excluded.class_end;
 end loop;
end $$;

create function public.admin_attendance_roster(session_date date)
returns table(student_id uuid,course_id uuid,name text,email text,course_title text,cw smallint,
 class_start time,class_end time,record_id uuid,status text,existing_count bigint)
language plpgsql stable security definer set search_path='' as $$
begin
 if public.current_role() is distinct from 'admin' then raise insufficient_privilege; end if;
 return query
 select d.id,c.id,d.name,d.email,c.title,effective.cw,effective.class_start,effective.class_end,
 saved.id,saved.status,coalesce(saved.total,0)
 from public.enrollments e
 join assessment_private.student_directory d on d.id=e.student_id and d.active
 join public.courses c on c.id=e.course_id and c.status='published'
 cross join lateral assessment_private.effective_course_schedule(d.id,c.id) effective
 left join lateral (
   select a.id,a.status,count(*) over() total from public.attendance a
   where a.student_id=d.id and a.course_id=c.id
   and a.starts_at>=session_date::timestamp at time zone 'Asia/Kolkata'
   and a.starts_at<(session_date+1)::timestamp at time zone 'Asia/Kolkata'
   order by a.starts_at,a.id limit 1
 ) saved on true
 where effective.cw=extract(dow from session_date)
 order by c.title,coalesce(d.name,d.email),d.id;
end $$;

create function public.admin_mark_attendance(session_date date, marks jsonb)
returns integer language plpgsql security definer set search_path='' as $$
declare entry record; session_row record; saved integer:=0;
begin
 if public.current_role() is distinct from 'admin' then raise insufficient_privilege; end if;
 if session_date is null or jsonb_typeof(marks) is distinct from 'array' or jsonb_array_length(marks)>250
 then raise exception 'Invalid attendance batch'; end if;
 perform pg_advisory_xact_lock(70061,session_date-date '2000-01-01');
 if exists(select 1 from jsonb_to_recordset(marks) as x(student uuid,course uuid)
 group by x.student,x.course having count(*)>1) then raise exception 'Duplicate sessions'; end if;
 for entry in
  select x.*,r.record_id,r.status as current_status,r.existing_count,r.class_start,r.student_id as eligible
  from jsonb_to_recordset(marks) as x(student uuid,course uuid,status text,previous text)
  left join public.admin_attendance_roster(session_date) r on r.student_id=x.student and r.course_id=x.course
 loop
  if entry.eligible is null or entry.status is null or entry.status not in ('present','absent')
    or entry.existing_count>1 or entry.current_status is distinct from entry.previous
    or entry.current_status in ('cancelled','holiday','excused') then raise exception 'Session changed or cannot be marked'; end if;
  if entry.record_id is null then
    insert into public.attendance(student_id,course_id,starts_at,status)
    values(entry.student,entry.course,
     (session_date+coalesce(entry.class_start,time '00:00')) at time zone 'Asia/Kolkata',entry.status);
  elsif entry.status is distinct from entry.current_status then
    update public.attendance set status=entry.status where id=entry.record_id;
  else continue;
  end if;
  saved:=saved+1;
 end loop;
 return saved;
end $$;

revoke all on function public.admin_save_course_hours(uuid,uuid[],uuid[],jsonb,jsonb),
 public.admin_attendance_roster(date),public.admin_mark_attendance(date,jsonb) from public,anon;
grant execute on function public.admin_save_course_hours(uuid,uuid[],uuid[],jsonb,jsonb),
 public.admin_attendance_roster(date),public.admin_mark_attendance(date,jsonb) to authenticated;

create or replace function public.admin_student_directory(search text, status text, course uuid, page integer, target uuid default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if public.current_role() is distinct from 'admin' then raise insufficient_privilege; end if;
 if page is null or page<1 or page>100000 or status not in ('','active','inactive','assigned','unassigned')
 or length(search)>254 then raise exception 'Invalid directory search'; end if;
 return (
 with matching as materialized (
   select d.* from assessment_private.student_directory d
   where (target is null or d.id=target)
   and (coalesce(search,'')='' or position(lower(search) in lower(concat_ws(' ',d.name,d.email,d.username)))>0)
   and (course is null or exists(select from public.enrollments e where e.student_id=d.id and e.course_id=course))
   and case status when 'active' then d.active when 'inactive' then not d.active
   when 'assigned' then exists(select from public.enrollments e where e.student_id=d.id)
   when 'unassigned' then not exists(select from public.enrollments e where e.student_id=d.id)
   else true end
 ), selected as (
   select * from matching order by lower(coalesce(name,email)),id limit 25 offset (page-1)*25
 ), entries as (
   select d.*, coalesce(schedule.courses,'[]') courses
   from selected d left join lateral (
     select jsonb_agg(jsonb_build_object('id',c.id,'title',c.title,'enrolled_at',e.enrolled_at,
       'cw',effective.cw,'override',o.cw_day,'class_start',effective.class_start,'class_end',effective.class_end,
       'start_override',o.class_start,'end_override',o.class_end,
       'lessons_total',stats->'lessons_total','lessons_completed',stats->'lessons_completed',
       'worksheets_total',stats->'worksheets_total','worksheets_completed',stats->'worksheets_completed',
       'attempts',stats->'attempts','present',stats->'present','absent',stats->'absent',
       'last_attempt',stats->'last_attempt') order by c.title,c.id) courses
     from public.enrollments e join public.courses c on c.id=e.course_id
     left join public.course_student_schedule o on o.course_id=c.id and o.student_id=d.id
     cross join lateral assessment_private.effective_course_schedule(d.id,c.id) effective
     cross join lateral (select public.admin_course_progress(c.id,d.id) stats offset 0) progress
     where e.student_id=d.id
   ) schedule on true
 )
 select jsonb_build_object('total',(select count(*) from matching),
 'rows',coalesce((select jsonb_agg(entries order by lower(coalesce(name,email)),id) from entries),'[]'))
 );
end $$;
