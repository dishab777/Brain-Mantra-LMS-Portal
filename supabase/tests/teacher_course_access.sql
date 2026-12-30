
begin;

insert into auth.users(id,email,raw_app_meta_data,raw_user_meta_data) values
 ('e1000000-0000-4000-8000-000000000001','teacher-rollback-a@example.test','{"brainmantra_provision":"teacher"}','{"full_name":"Rollback Teacher A"}'),
 ('e1000000-0000-4000-8000-000000000002','teacher-rollback-b@example.test','{"brainmantra_provision":"teacher"}','{"full_name":"Rollback Teacher B"}'),
 ('e1000000-0000-4000-8000-000000000003','student-rollback-a@example.test','{}','{"full_name":"Rollback Student A","brainmantra_provision":"teacher"}'),
 ('e1000000-0000-4000-8000-000000000004','student-rollback-b@example.test','{}','{"full_name":"Rollback Student B"}'),
 ('e1000000-0000-4000-8000-000000000005','admin-rollback@example.test','{}','{"full_name":"Rollback Admin"}');
update public.profiles set role='admin' where id='e1000000-0000-4000-8000-000000000005';
insert into public.courses(id,title,code,status) values
 ('e2000000-0000-4000-8000-000000000001','Rollback A','QA-TEACHER-A','published'),
 ('e2000000-0000-4000-8000-000000000002','Rollback B','QA-TEACHER-B','published');
insert into public.enrollments(course_id,student_id) values
 ('e2000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000003'),
 ('e2000000-0000-4000-8000-000000000002','e1000000-0000-4000-8000-000000000004');
insert into public.attendance(course_id,student_id,starts_at,status)
values ('e2000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000003',now(),'present');
insert into public.resources(course_id,title,storage_path,file_name,mime_type,byte_size) values
 ('e2000000-0000-4000-8000-000000000001','Rollback resource','e2000000-0000-4000-8000-000000000001/rollback.csv','rollback.csv','text/csv',1);
insert into storage.objects(bucket_id,name) values
 ('lesson-files','e2000000-0000-4000-8000-000000000001/rollback.csv');

insert into public.course_student_schedule(course_id,student_id,cw_day,class_start,class_end) values
 ('e2000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000003',3,'10:00','11:00');
set local role authenticated;
set local request.jwt.claim.sub='e1000000-0000-4000-8000-000000000005';
select public.admin_set_teacher_assignment('e1000000-0000-4000-8000-000000000001','e2000000-0000-4000-8000-000000000001',true);
select public.admin_set_teacher_assignment('e1000000-0000-4000-8000-000000000002','e2000000-0000-4000-8000-000000000002',true);
select public.admin_set_teacher_assignment('e1000000-0000-4000-8000-000000000001','e2000000-0000-4000-8000-000000000001',true);
set local request.jwt.claim.sub='e1000000-0000-4000-8000-000000000001';
do $$
declare own uuid:='e2000000-0000-4000-8000-000000000001';
begin
 if public.current_role()<>'teacher' or public.is_course_teacher(own) then raise exception 'Teacher access was not removed'; end if;
 if exists(select from public.courses) or exists(select from public.attendance)
    or exists(select from public.course_teachers) then raise exception 'Teacher academic data leaked'; end if;
 if exists(select from public.resources where course_id=own)
    or exists(select from storage.objects where name='e2000000-0000-4000-8000-000000000001/rollback.csv')
    then raise exception 'Teacher resource or storage access leaked'; end if;
 begin perform public.teacher_students(null,''); raise exception 'Teacher roster accepted'; exception when insufficient_privilege then null; end;
 begin perform public.admin_evaluation_queue(null,false); raise exception 'Teacher queue accepted'; exception when insufficient_privilege then null; end;
 begin perform public.admin_build_worksheet(own,'Denied','', '[]'::jsonb); raise exception 'Teacher builder accepted'; exception when insufficient_privilege then null; end;
 begin perform public.admin_set_teacher_assignment(auth.uid(),own,true); raise exception 'Self assignment accepted'; exception when insufficient_privilege then null; end;
end $$;
set local request.jwt.claim.sub='e1000000-0000-4000-8000-000000000005';
do $$ declare v uuid; sections jsonb:='[{"title":"Rollback section","mode":"practice","presentation":"single","questions":[{"prompt":"Rollback prompt","type":"short_answer","marks":1}]}]';
begin
 if (select count(*) from public.course_teachers) <> 2 then raise exception 'Teacher assignments not preserved for admin'; end if;
 v:=public.admin_build_worksheet('e2000000-0000-4000-8000-000000000001','Rollback worksheet','Instructions',sections);
 if public.admin_preview(v)#>>'{0,questions,0,prompt}'<>'Rollback prompt' then raise exception 'Admin preview missing';end if;
 perform public.admin_publish(v,true);
 perform set_config('qa.version',v::text,true);
end $$;

reset role;
do $$
begin
 perform set_config('qa.section',(select id::text from public.worksheet_sections where worksheet_version_id=current_setting('qa.version')::uuid),true);
 perform set_config('qa.question',(select question_version_id::text from public.section_questions where worksheet_version_id=current_setting('qa.version')::uuid),true);
end $$;

set local role authenticated;
set local request.jwt.claim.sub='e1000000-0000-4000-8000-000000000003';
do $$ declare at_id uuid; s uuid:=current_setting('qa.section')::uuid;
begin
 if public.current_role()<>'student' then raise exception 'User metadata affected trusted role'; end if;
 select attempt_id into strict at_id from public.start_or_resume_worksheet(current_setting('qa.version')::uuid);
 perform public.assessment_action(at_id,'enter',s);
 perform public.save_worksheet_answer(at_id,s,current_setting('qa.question')::uuid,0,'"Rollback response"');
 perform public.assessment_action(at_id,'submit',s);
 perform public.assessment_action(at_id,'final');
 perform set_config('qa.attempt',at_id::text,true);
end $$;

set local request.jwt.claim.sub='e1000000-0000-4000-8000-000000000004';
do $$ begin
 begin perform public.assessment_state(current_setting('qa.attempt')::uuid); raise exception 'Cross-student result accepted'; exception when insufficient_privilege or no_data_found then null; end;
 begin perform public.admin_evaluation_queue(null,false); raise exception 'Student evaluation access accepted'; exception when insufficient_privilege then null; end;
end $$;
set local request.jwt.claim.sub='e1000000-0000-4000-8000-000000000001';
do $$ begin
 begin perform public.admin_evaluation_queue(null,false); raise exception 'Teacher queue accepted'; exception when insufficient_privilege then null; end;
 begin perform public.admin_evaluate(current_setting('qa.section')::uuid,current_setting('qa.question')::uuid,0.7,'Denied'); raise exception 'Teacher grading accepted'; exception when insufficient_privilege then null; end;
end $$;
set local request.jwt.claim.sub='e1000000-0000-4000-8000-000000000005';
do $$ declare target record;
begin
 select * into strict target from public.admin_evaluation_queue(null,false);
 perform public.admin_evaluate(target.section,target.question,0.7,'Rollback admin feedback');
 if exists(select from public.admin_evaluation_queue(null,false)) then raise exception 'Grading queue not updated';end if;
end $$;
set local request.jwt.claim.sub='e1000000-0000-4000-8000-000000000003';
do $$ begin
 if public.assessment_state(current_setting('qa.attempt')::uuid)->'timing'
   ->(current_setting('qa.section'))->'items' @> '[{"earned":0.7,"feedback":"Rollback admin feedback"}]' is not true
 then raise exception 'Student did not receive the admin grade';end if;
end $$;

set local request.jwt.claim.sub='e1000000-0000-4000-8000-000000000005';
select public.admin_set_teacher_assignment('e1000000-0000-4000-8000-000000000001','e2000000-0000-4000-8000-000000000001',false);
set local request.jwt.claim.sub='e1000000-0000-4000-8000-000000000001';
do $$ begin
 if exists(select from public.courses) then raise exception 'Teacher course access remained';end if;
end $$;
reset role;
update public.profiles set is_active=false where id='e1000000-0000-4000-8000-000000000002';
set local role authenticated;
set local request.jwt.claim.sub='e1000000-0000-4000-8000-000000000002';
do $$ begin
 if exists(select from public.courses) then raise exception 'Inactive teacher retained course access'; end if;
 begin perform public.teacher_students(null,'');raise exception 'Inactive roster accepted';
 exception when insufficient_privilege then null;end;
end $$;
rollback;
