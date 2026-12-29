begin;
do $$
declare administrator uuid:=gen_random_uuid(); learner uuid:=gen_random_uuid(); other uuid:=gen_random_uuid();
 course_a uuid:=gen_random_uuid(); course_b uuid:=gen_random_uuid();
 monday date:='2026-12-28'; marks jsonb;
begin
 insert into auth.users(id) values(administrator),(learner),(other);
 update public.profiles set role='admin' where id=administrator;
 insert into public.courses(id,code,title,status) values
 (course_a,course_a::text,'Rollback A','published'),(course_b,course_b::text,'Rollback B','published');
 perform set_config('request.jwt.claim.sub',administrator::text,true);
 if not exists(select from public.admin_course_catalog() where id=course_a and enrolled=0 and published_lessons=0)
 then raise exception 'Empty course omitted'; end if;
 perform public.admin_save_course_hours(learner,'{}',array[course_a,course_b],
 jsonb_build_object(course_a,1,course_b,3),jsonb_build_object(course_a,jsonb_build_object('start','15:30','end','17:00')));
 if (select count(*) from public.admin_attendance_roster(monday) where student_id=learner)<>1
 or (select class_start from public.admin_attendance_roster(monday) where student_id=learner) is distinct from time '15:30'
 then raise exception 'Roster or class hours wrong'; end if;
 if exists(select from public.attendance where student_id=learner) then raise exception 'Unmarked row was created';end if;
 marks:=jsonb_build_array(jsonb_build_object('student',learner,'course',course_a,'status','present','previous',null));
 if public.admin_mark_attendance(monday,marks)<>1 then raise exception 'Mark not saved';end if;
 if (select starts_at from public.attendance where student_id=learner) is distinct from '2026-12-28 10:00Z'::timestamptz then raise exception 'Wrong timezone';end if;
 begin perform public.admin_mark_attendance(monday,marks);raise exception 'Stale edit allowed' using errcode='22000';exception when sqlstate 'P0001' then null;end;
 marks:=jsonb_build_array(jsonb_build_object('student',learner,'course',course_a,'status','absent','previous','present'));
 perform public.admin_mark_attendance(monday,marks);
 if (select count(*) from public.attendance where student_id=learner and status='absent')<>1 then raise exception 'Edit failed';end if;
 begin perform public.admin_mark_attendance(monday+1,marks);raise exception 'Wrong weekday allowed' using errcode='22000';exception when sqlstate 'P0001' then null;end;
 begin perform public.admin_save_course_hours(learner,array[course_a,course_b],array[course_a],
 '{}'::jsonb,jsonb_build_object(course_a,jsonb_build_object('start','17:00','end','15:00')));
 raise exception 'Invalid hours accepted' using errcode='22000';exception when sqlstate 'P0001' then null;end;
 if (select count(*) from public.enrollments where student_id=learner)<>2 then raise exception 'Assignment not atomic';end if;
 perform set_config('request.jwt.claim.sub',learner::text,true);
 begin perform public.admin_mark_attendance(monday,marks);raise exception 'Student wrote attendance';exception when insufficient_privilege then null;end;
 begin perform public.admin_course_catalog();raise exception 'Student accessed admin catalog';exception when insufficient_privilege then null;end;
 begin perform public.admin_attendance_roster(monday);raise exception 'Student read roster';exception when insufficient_privilege then null;end;
end $$;
rollback;
