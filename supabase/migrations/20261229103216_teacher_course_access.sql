
-- The enum and enrollment tables already exist. Existing identities and assignments are retained.
alter table public.profiles drop constraint supported_role;
alter table public.profiles add constraint supported_role check (role in ('admin','student','teacher'));

create or replace function public.is_course_teacher(target_course uuid) returns boolean
language sql stable security invoker set search_path = '' as $$
  select public.current_role() = 'teacher' and exists (
    select from public.course_teachers ct where ct.teacher_id = auth.uid() and ct.course_id = target_course
  )
$$;

-- A course assignment grants content access, with attendance and announcements remaining read-only.
alter policy attendance_staff on public.attendance
  using (public.current_role()='admin')
  with check (public.current_role()='admin' and exists(
    select from public.enrollments e where e.student_id=attendance.student_id and e.course_id=attendance.course_id));
create policy teacher_reads_attendance on public.attendance for select to authenticated
  using (public.is_course_teacher(course_id) and exists(
    select from public.enrollments e where e.student_id=attendance.student_id and e.course_id=attendance.course_id));
alter policy announcements_staff on public.announcements
  using (public.current_role()='admin')
  with check (public.current_role()='admin' and author_id=auth.uid());
create policy teacher_reads_announcements on public.announcements for select to authenticated using (
  public.current_role()='teacher' and archived_at is null and published_at<=now()
  and (expires_at is null or expires_at>now()) and (course_id is null or public.is_course_teacher(course_id))
);
create policy teacher_reads_course_schedule on public.course_schedule for select to authenticated
  using (public.is_course_teacher(course_id));

-- Teacher worksheet writes go through the same validated builder and publish RPCs as admin writes.
do $$
declare t text;
begin
  foreach t in array array['worksheets','worksheet_versions','worksheet_questions','questions','question_versions'] loop
    execute format('create policy teacher_builder_insert on public.%I as restrictive for insert to authenticated with check (public.current_role() is distinct from ''teacher'')',t);
    execute format('create policy teacher_builder_update on public.%I as restrictive for update to authenticated using (public.current_role() is distinct from ''teacher'') with check (public.current_role() is distinct from ''teacher'')',t);
    execute format('create policy teacher_builder_delete on public.%I as restrictive for delete to authenticated using (public.current_role() is distinct from ''teacher'')',t);
  end loop;
end $$;

alter table public.resources add constraint resource_course_storage_prefix
  check (split_part(storage_path,'/',1)=course_id::text) not valid;
create policy teacher_reads_own_detached_files on storage.objects for select to authenticated using (
  bucket_id='lesson-files' and owner_id=(select auth.uid())::text
  and exists(select from public.course_teachers a where a.teacher_id=(select auth.uid())
    and a.course_id::text=split_part(objects.name,'/',1) and public.is_course_teacher(a.course_id))
);
create policy teacher_removes_detached_files on storage.objects for delete to authenticated using (
  bucket_id='lesson-files' and exists(select from public.course_teachers a where a.teacher_id=(select auth.uid())
    and a.course_id::text=split_part(objects.name,'/',1) and public.is_course_teacher(a.course_id))
  and not exists(select from public.resources r where r.storage_path=objects.name)
);

-- Only Auth administration can stamp app metadata at account creation.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 insert into public.profiles(id,full_name,role) values(new.id,coalesce(
 assessment_private.valid_student_name(new.raw_user_meta_data->>'full_name'),
 assessment_private.valid_student_name(new.raw_user_meta_data->>'name'),''),
 case when new.raw_app_meta_data->>'brainmantra_provision'='teacher' then 'teacher'::public.app_role
 else 'student'::public.app_role end);
 return new;
end $$;

create function public.admin_teacher_directory(search text, target_course uuid)
returns table(id uuid,name text,email text,active boolean,assigned boolean)
language plpgsql stable security definer set search_path='' as $$
begin
 if public.current_role() is distinct from 'admin' then raise insufficient_privilege; end if;
 return query select p.id,p.full_name,u.email::text,p.is_active,
   exists(select from public.course_teachers a where a.teacher_id=p.id and a.course_id=target_course)
 from public.profiles p join auth.users u on u.id=p.id
 where p.role='teacher' and position(lower(coalesce(search,'')) in lower(concat_ws(' ',p.full_name,u.email)))>0
 order by lower(p.full_name),p.id;
end $$;

create function public.admin_set_teacher_assignment(target_teacher uuid, target_course uuid, assigned boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
 if public.current_role() is distinct from 'admin' then raise insufficient_privilege; end if;
 perform from public.profiles where id=target_teacher and role='teacher' for update;
 if not found then raise exception 'Teacher unavailable'; end if;
 if assigned then
   insert into public.course_teachers(course_id,teacher_id) values(target_course,target_teacher) on conflict do nothing;
 else
   delete from public.course_teachers where course_id=target_course and teacher_id=target_teacher;
 end if;
end $$;

create function public.update_teacher_name(display_name text) returns void
language plpgsql security definer set search_path='' as $$
declare clean text:=assessment_private.valid_student_name(display_name);
begin
 if public.current_role() is distinct from 'teacher' then raise insufficient_privilege; end if;
 if clean is null then raise exception 'Invalid display name'; end if;
 update public.profiles set full_name=clean where id=auth.uid() and is_active and role='teacher';
end $$;

revoke all on function public.admin_teacher_directory(text,uuid),public.admin_set_teacher_assignment(uuid,uuid,boolean),
 public.update_teacher_name(text) from public,anon;
grant execute on function public.admin_teacher_directory(text,uuid),public.admin_set_teacher_assignment(uuid,uuid,boolean),
 public.update_teacher_name(text) to authenticated;

-- Reuse the existing staff operations, with authorization on the authoritative course.
create or replace function public.admin_build_worksheet(course uuid,title text,instructions text,sections jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare w uuid;v uuid;s uuid;q uuid;ver uuid;part jsonb;item jsonb;i int:=0;j int;n int:=0;
begin
 if public.current_role() is distinct from 'admin' and public.is_course_teacher(course) is not true then raise insufficient_privilege; end if;
 if length(trim(title)) not between 1 and 180 or jsonb_typeof(sections)<>'array' or jsonb_array_length(sections) not between 1 and 80 then raise exception 'Invalid worksheet';end if;
 insert into public.worksheets(course_id,title,created_by) values(course,title,auth.uid()) returning id into w;
 insert into public.worksheet_versions(worksheet_id,course_id,version,title,instructions) values(w,course,1,title,instructions) returning id into v;
 for part in select value from jsonb_array_elements(sections) loop
 i:=i+1;j:=0;
 insert into public.worksheet_sections(worksheet_version_id,course_id,title,position,mode,presentation,ideal_seconds,required)
 values(v,course,part->>'title',i,part->>'mode',part->>'presentation',(part->>'seconds')::int,coalesce((part->>'required')::boolean,true)) returning id into s;
 if coalesce(jsonb_array_length(part->'questions'),0)=0 then raise exception 'Empty section';end if;
 for item in select value from jsonb_array_elements(part->'questions') loop
 n:=n+1;j:=j+1;
 if nullif(trim(item->>'prompt'),'') is null then raise exception 'Missing question';end if;
 insert into public.questions(course_id,created_by) values(course,auth.uid()) returning id into q;
 insert into public.question_versions(question_id,course_id,version,question_type,prompt,options,answer_key,marks)
 values(q,course,1,(item->>'type')::public.question_type,item->>'prompt',coalesce(item->'options','[]'),coalesce(item->'key','{}'),(item->>'marks')::numeric) returning id into ver;
 insert into public.worksheet_questions values(v,ver,course,n,(item->>'marks')::numeric);
 insert into public.section_questions values(s,v,course,ver,j,(item->>'retries')::smallint);
 end loop;end loop;
 return v;
end $$;

create or replace function public.admin_publish(version_id uuid,visible boolean) returns void language plpgsql security definer set search_path='' as $$
declare w uuid; target_course uuid;
begin
 select worksheet_id,course_id into w,target_course from public.worksheet_versions where id=version_id;
 if public.current_role() is distinct from 'admin' and public.is_course_teacher(target_course) is not true then raise insufficient_privilege; end if;
 if w is null then raise exception 'Worksheet unavailable'; end if;
 perform 1 from public.worksheets where id=w for update;
 if visible and not exists(select from public.worksheet_sections s where s.worksheet_version_id=version_id) then raise exception 'Worksheet has no sections'; end if;
 if visible then update public.worksheet_versions set published_at=now() where id=version_id and published_at is null;end if;
 update public.worksheets set status=case when visible then 'published'::public.content_status else 'archived'::public.content_status end where id=w;
 insert into public.audit_events(actor_id,action,entity_type,entity_id) values(auth.uid(),case when visible then 'publish' else 'archive' end,'worksheet',w);
end $$;

create or replace function public.admin_preview(target uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare target_course uuid;
begin
 select course_id into target_course from public.worksheet_versions where id=target;
 if public.current_role() is distinct from 'admin' and public.is_course_teacher(target_course) is not true then raise insufficient_privilege; end if;
 return (select jsonb_agg(jsonb_build_object('title',s.title,'mode',s.mode,'questions',(select jsonb_agg(jsonb_build_object('prompt',q.prompt,'options',q.options,'marks',q.marks) order by sq.position) from public.section_questions sq join public.question_versions q on q.id=sq.question_version_id where sq.section_id=s.id)) order by s.position) from public.worksheet_sections s where s.worksheet_version_id=target);
end $$;

create or replace function public.admin_course_roster(target_course uuid, roster_page integer)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if public.current_role() is distinct from 'admin' and public.is_course_teacher(target_course) is not true then raise insufficient_privilege; end if;
  if roster_page is null or roster_page not between 1 and 100000 then raise exception 'Invalid roster page'; end if;
  return (
    with members as materialized (
      select d.id,d.name,d.email,d.username,d.active,e.enrolled_at
      from public.enrollments e join assessment_private.student_directory d on d.id=e.student_id
      where e.course_id=target_course
    ), roster as (
      select m.id,m.name,case when public.current_role()='admin' then m.email end email,
        case when public.current_role()='admin' then m.username end username,m.active,m.enrolled_at,
        effective.cw,effective.class_start effective_start,effective.class_end effective_end,o.cw_day,o.class_start,o.class_end
      from (select * from members order by lower(coalesce(name,email)),id limit 25 offset (roster_page-1)*25) m
      left join public.course_student_schedule o on o.course_id=target_course and o.student_id=m.id
      cross join lateral assessment_private.effective_course_schedule(m.id,target_course) effective
    )
    select jsonb_build_object('total',(select count(*) from members),
      'rows',coalesce((select jsonb_agg(to_jsonb(r) order by lower(coalesce(r.name,r.email)),r.id) from roster r),'[]'))
  );
end $$;

create or replace function public.admin_course_progress(target_course uuid, target_student uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if public.current_role() is distinct from 'admin' and public.is_course_teacher(target_course) is not true then raise insufficient_privilege; end if;
 if public.current_role()='teacher' and not exists(
   select from public.enrollments e where e.course_id=target_course and e.student_id=target_student
 ) then raise insufficient_privilege; end if;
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

create or replace function public.admin_evaluation_queue(target_course uuid, include_graded boolean)
returns table(section uuid,question uuid,student_name text,worksheet text,prompt text,
  answer jsonb,possible numeric,earned numeric,feedback text,submitted timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if public.current_role() is distinct from 'admin' and public.current_role() is distinct from 'teacher'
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

create or replace function public.admin_evaluate(section uuid,question uuid,marks numeric,note text) returns void language plpgsql security definer set search_path='' as $$
begin
 if public.current_role() is distinct from 'admin' and not exists (
    select from public.section_attempts s join public.worksheet_attempts a on a.id=s.attempt_id
    join public.enrollments en on en.course_id=a.course_id and en.student_id=a.student_id
    where s.id=section and public.is_course_teacher(a.course_id)
 ) then raise insufficient_privilege; end if;
 if marks is null or marks<>round(marks,2) or length(note)>4000 then raise exception 'Invalid grade';end if;
 update public.response_evaluations e set earned=marks,feedback=note,evaluator_id=auth.uid(),evaluated_at=now()
 from public.section_attempts s join public.worksheet_attempts a on a.id=s.attempt_id
 where e.section_attempt_id=section and e.question_version_id=question and s.id=section and a.submitted_at is not null and e.earned is null and marks between 0 and e.possible
 and (public.current_role()='admin' or (public.is_course_teacher(a.course_id) and exists(
   select from public.enrollments en where en.course_id=a.course_id and en.student_id=a.student_id)));
 if not found then raise exception 'Evaluation unavailable';end if;
 insert into public.audit_events(actor_id,action,entity_type,entity_id) values(auth.uid(),'grade.recorded.'||question,'section_attempt',section);
end $$;

create function public.teacher_students(selected_course uuid, search_text text, selected_student uuid default null)
returns table(student uuid,course uuid,student_name text,course_title text,enrolled_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
 if public.current_role() is distinct from 'teacher' then raise insufficient_privilege; end if;
 return query select e.student_id,e.course_id,d.name,c.title,e.enrolled_at
 from public.course_teachers a join public.enrollments e on e.course_id=a.course_id
 join assessment_private.student_directory d on d.id=e.student_id join public.courses c on c.id=e.course_id
 where a.teacher_id=auth.uid()
   and (selected_course is null or e.course_id=selected_course)
   and (selected_student is null or e.student_id=selected_student)
   and (coalesce(search_text,'')='' or position(lower(search_text) in lower(coalesce(d.name,'')))>0)
 order by lower(d.name) nulls last,e.student_id,e.course_id;
end $$;
revoke all on function public.teacher_students(uuid,text,uuid) from public,anon;
grant execute on function public.teacher_students(uuid,text,uuid) to authenticated;
