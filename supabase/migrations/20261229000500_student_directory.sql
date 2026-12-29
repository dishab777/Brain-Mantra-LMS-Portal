create function assessment_private.valid_student_name(value text) returns text
language sql immutable set search_path='' as $$
 select case when length(btrim(value)) between 1 and 120
 and lower(btrim(value)) not in ('learner','student','new user','unnamed user')
 and position('@' in value)=0 then btrim(value) end
$$;

create view assessment_private.student_directory as
 select p.id,coalesce(assessment_private.valid_student_name(s.student_name),
   assessment_private.valid_student_name(u.raw_user_meta_data->>'full_name'),
   assessment_private.valid_student_name(u.raw_user_meta_data->>'name'),
   assessment_private.valid_student_name(p.full_name)) name,
   l.username::text,u.email::text,p.is_active active,p.created_at,u.last_sign_in_at
 from public.profiles p join auth.users u on u.id=p.id
 left join public.student_profiles s on s.student_id=p.id
 left join student_access.logins l on l.student=p.id where p.role='student';

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 insert into public.profiles(id,full_name) values(new.id,coalesce(
 assessment_private.valid_student_name(new.raw_user_meta_data->>'full_name'),
 assessment_private.valid_student_name(new.raw_user_meta_data->>'name'),''));
 return new;
end $$;

create or replace function public.admin_students()
returns table(id uuid,name text,username text,email text,active boolean,assigned uuid[],submitted bigint)
language plpgsql stable security definer set search_path='' as $$
begin
 if public.current_role() is distinct from 'admin' then raise insufficient_privilege; end if;
 return query select d.id,d.name,d.username,d.email,d.active,
 array(select e.course_id from public.enrollments e where e.student_id=d.id order by e.course_id),
 (select count(*) from public.worksheet_attempts a where a.student_id=d.id and a.submitted_at is not null)
 from assessment_private.student_directory d order by d.name,d.id;
end $$;

create function public.admin_student_directory(search text, status text, course uuid, page integer, target uuid default null)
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
       'cw',effective.cw,'override',o.cw_day,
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

create function public.admin_save_student_assignments(target uuid, expected uuid[], selected uuid[], weekdays jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare entry record;
begin
 if public.current_role() is distinct from 'admin' then raise insufficient_privilege; end if;
 if jsonb_typeof(weekdays) is distinct from 'object' then raise exception 'Invalid weekdays'; end if;
 perform public.admin_assign_courses(target,expected,selected);
 for entry in select * from jsonb_each_text(weekdays) loop
   if not coalesce(entry.key::uuid=any(selected),false) or
      (entry.value is not null and entry.value !~ '^[0-6]$') then raise exception 'Invalid weekday assignment'; end if;
   insert into public.course_student_schedule(course_id,student_id,cw_day)
   values(entry.key::uuid,target,entry.value::smallint)
   on conflict(course_id,student_id) do update set cw_day=excluded.cw_day;
 end loop;
end $$;

create function public.admin_correct_student_name(target uuid, full_name text)
returns void language plpgsql security definer set search_path='' as $$
declare clean text:=assessment_private.valid_student_name(full_name);
begin
 if public.current_role() is distinct from 'admin' then raise insufficient_privilege; end if;
 if clean is null then raise exception 'Enter a full name'; end if;
 perform 1 from public.profiles where id=target and role='student' for update;
 if not found then raise exception 'Unknown student'; end if;
 insert into public.student_profiles(student_id,student_name) values(target,clean)
 on conflict(student_id) do update set student_name=excluded.student_name;
 update public.profiles set full_name=clean where id=target;
end $$;

create function public.admin_dashboard_counts() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if public.current_role() is distinct from 'admin' then raise insufficient_privilege; end if;
 return (select jsonb_build_object(
   'Registered students',count(*),
   'Active students',count(*) filter(where p.is_active),
   'Inactive students',count(*) filter(where not p.is_active),
   'Without courses',count(*) filter(where not exists(select from public.enrollments e where e.student_id=p.id)),
   'Available courses',(select count(*) from public.courses where status='published'),
   'Enrollments',(select count(*) from public.enrollments),
   'Published worksheets',(select count(*) from public.worksheets where status='published'),
   'Submitted worksheets',(select count(*) from public.worksheet_attempts where submitted_at is not null),
   'Pending evaluations',(select count(*) from public.response_evaluations e join public.section_attempts s on s.id=e.section_attempt_id
      join public.worksheet_attempts a on a.id=s.attempt_id where a.submitted_at is not null and e.earned is null)
 ) from public.profiles p where p.role='student');
end $$;

revoke all on function public.admin_student_directory(text,text,uuid,integer,uuid),
 public.admin_save_student_assignments(uuid,uuid[],uuid[],jsonb),public.admin_correct_student_name(uuid,text),
 public.admin_dashboard_counts() from public,anon;
grant execute on function public.admin_student_directory(text,text,uuid,integer,uuid),
 public.admin_save_student_assignments(uuid,uuid[],uuid[],jsonb),public.admin_correct_student_name(uuid,text),
 public.admin_dashboard_counts() to authenticated;
