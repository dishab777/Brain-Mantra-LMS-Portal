begin;
do $$
declare administrator uuid:=gen_random_uuid(); learner uuid:=gen_random_uuid(); course_a uuid:=gen_random_uuid(); course_b uuid:=gen_random_uuid();
 course_c uuid:=gen_random_uuid(); day integer; candidate uuid; cw_day integer; kind text;
 stamp timestamptz; blocked text; worksheet uuid; version_id uuid; attempt uuid; today integer;
begin
 insert into auth.users(id) values(learner),(administrator);
 update public.profiles set role='admin' where id=administrator;
 insert into public.courses(id,title,code) values(course_a,'Rollback A',course_a::text),(course_b,'Rollback B',course_b::text),(course_c,'Rollback C',course_c::text);
 insert into public.course_schedule(course_id,cw_day,class_start,class_end)
 values(course_a,1,'09:00','10:00'),(course_b,3,'09:00','10:00'),(course_c,5,'09:00','10:00');
 for candidate,cw_day in select * from (values(course_a,1),(course_b,3),(course_c,5)) courses loop
  for day in 1..7 loop
   stamp:='2026-12-28 04:00:00Z'::timestamptz+(day-1)*interval '1 day';
   foreach kind in array array['CW','HW'] loop
    blocked:=assessment_private.worksheet_schedule_status(learner,candidate,kind,null,null,stamp);
    if (blocked is null) is distinct from (case when kind='CW' then day=cw_day else day<>cw_day end)
    then raise exception 'Schedule mismatch'; end if;
   end loop;
  end loop;
 end loop;
 if assessment_private.worksheet_schedule_status(learner,course_a,'CW',null,null,'2026-12-28 03:00Z') is null then
  raise exception 'CW accepted before class';
 end if;
 if assessment_private.worksheet_schedule_status(learner,course_a,'HW',null,null,'2026-12-27 19:00Z') is null then
  raise exception 'Midnight in Kolkata ignored';
 end if;
 insert into public.course_student_schedule(course_id,student_id,cw_day) values(course_a,learner,3);
 if assessment_private.worksheet_schedule_status(learner,course_a,'CW',null,null,'2026-12-30 04:00Z') is not null then
  raise exception 'Override ignored';
 end if;
 insert into public.enrollments(course_id,student_id) values(course_a,learner);
 update public.courses set status='published' where id=course_a;
 insert into public.worksheets(course_id,title,status) values(course_a,'Rollback worksheet','published') returning id into worksheet;
 insert into public.worksheet_versions(worksheet_id,course_id,version,title,published_at)
 values(worksheet,course_a,1,'Rollback worksheet',now()) returning id into version_id;
 insert into public.worksheet_dates(version_id,kind) values(version_id,'CW');
 today:=extract(dow from now() at time zone 'Asia/Kolkata');
 update public.course_student_schedule set cw_day=(today+1)%7 where student_id=learner;
 perform set_config('request.jwt.claim.sub',learner::text,true);
 begin
  perform public.start_or_resume_worksheet(version_id);
  raise exception 'Direct start succeeded outside scheduled day';
 exception when insufficient_privilege then null;
 end;
 update public.course_student_schedule set cw_day=today,class_start='00:00',class_end='24:00' where student_id=learner;
 select attempt_id into strict attempt from public.start_or_resume_worksheet(version_id);
 update public.course_student_schedule set cw_day=(today+1)%7 where student_id=learner;
 if (select attempt_id from public.start_or_resume_worksheet(version_id)) is distinct from attempt then
  raise exception 'Existing attempt did not resume';
 end if;
 if public.student_portal()->'course_schedules'->0->>'cw' is distinct from ((today+1)%7)::text then
  raise exception 'Portal shows the wrong effective schedule';
 end if;
 begin
  perform public.admin_course_progress(course_a,learner);
  raise exception 'Student was allowed to read admin report';
 exception when insufficient_privilege then null;
 end;
 perform set_config('request.jwt.claim.sub',administrator::text,true);
 if public.admin_course_progress(course_a,learner)->>'attempts' is distinct from '1'
 or public.admin_course_progress(course_a,learner)->>'worksheets_completed' is distinct from '0'
 or public.admin_course_progress(course_b,learner)->>'worksheets_total' is distinct from '0' then
  raise exception 'Course report did not isolate attempt, completion, and empty course';
 end if;
end $$;
rollback;
