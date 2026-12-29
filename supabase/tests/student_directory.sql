begin;
do $$
declare administrator uuid:=gen_random_uuid(); learner uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); d uuid:=gen_random_uuid(); result jsonb;
begin
 insert into auth.users(id,raw_user_meta_data) values(administrator,'{}'),(learner,'{"name":"Directory QA Student"}');
 update public.profiles set role='admin' where id=administrator;
 insert into public.courses(id,code,title) values(c,c::text,'Rollback course A'),(d,d::text,'Rollback course B');
 perform set_config('request.jwt.claim.sub',administrator::text,true);
 result:=public.admin_student_directory('Directory QA Student','unassigned',null,1,learner);
 if result->>'total'<>'1' or result#>>'{rows,0,name}'<>'Directory QA Student' then raise exception 'Directory search or name failed';end if;
 if public.admin_student_directory('Directory QA Student','unassigned',null,2,learner)->'rows'<>'[]' then raise exception 'Directory pagination failed';end if;
 perform public.admin_save_student_assignments(learner,'{}',array[c,d,c],jsonb_build_object(c,1,d,3));
 result:=public.admin_student_directory('','active',c,1,learner);
 if jsonb_array_length(result#>'{rows,0,courses}')<>2 then raise exception 'Assignment count failed';end if;
 if (select cw from assessment_private.effective_course_schedule(learner,d))<>3 then raise exception 'Override failed';end if;
 begin
  perform public.admin_save_student_assignments(learner,array[c,d],array[c],jsonb_build_object(c,9));
  raise exception 'Unexpected success' using errcode='22000';
 exception when sqlstate 'P0001' then null;
 end;
 if (select count(*) from public.enrollments where student_id=learner)<>2 then raise exception 'Assignment rollback failed';end if;
 perform public.admin_save_student_assignments(learner,array[c,d],array[c],jsonb_build_object(c,5));
 if exists(select from public.enrollments where student_id=learner and course_id=d) then raise exception 'Removal failed';end if;
 perform public.admin_correct_student_name(learner,'Corrected QA Student');
 if public.admin_student_directory('Corrected QA Student','active',c,1,learner)#>>'{rows,0,name}'<>'Corrected QA Student' then raise exception 'Name correction failed';end if;
 perform set_config('request.jwt.claim.sub',learner::text,true);
 begin perform public.admin_student_directory('','',null,1);raise exception 'Directory access leaked';exception when insufficient_privilege then null;end;
 begin perform public.admin_save_student_assignments(learner,array[c],array[d],'{}');raise exception 'Assignment access leaked';exception when insufficient_privilege then null;end;
end $$;
rollback;
