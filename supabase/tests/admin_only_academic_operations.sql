begin;
insert into auth.users(id,email,raw_app_meta_data,raw_user_meta_data) values
 ('e1000000-0000-4000-8000-000000000001','teacher-rollback-a@example.test','{"brainmantra_provision":"teacher"}','{"full_name":"Test Teacher"}'),
 ('e1000000-0000-4000-8000-000000000005','admin-rollback@example.test','{}','{"full_name":"Test Admin"}');
update public.profiles set role='admin' where id='e1000000-0000-4000-8000-000000000005';
insert into public.courses(id,title,code,status) values ('e2000000-0000-4000-8000-000000000001','Rollback A','QA-ADMIN-ONLY','draft');
insert into public.course_teachers(course_id,teacher_id) values ('e2000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000001');
set local role authenticated;
set local request.jwt.claim.sub='e1000000-0000-4000-8000-000000000001';
do $$ begin
 if public.current_role() <> 'teacher' or public.is_course_teacher('e2000000-0000-4000-8000-000000000001') then raise exception 'teacher authorization not disabled'; end if;
 if exists(select from public.courses where id='e2000000-0000-4000-8000-000000000001') then raise exception 'teacher course access permitted'; end if;
 begin perform public.admin_evaluation_queue(null,false); raise exception 'teacher queue access permitted'; exception when insufficient_privilege then null; end;
 begin perform public.teacher_students(null,''); raise exception 'teacher RPC access permitted'; exception when insufficient_privilege then null; end;
end $$;
set local request.jwt.claim.sub='e1000000-0000-4000-8000-000000000005';
do $$ begin
 if public.current_role() <> 'admin' then raise exception 'admin role missing'; end if;
 perform public.admin_evaluation_queue(null,false);
 if not exists(select from public.courses where id='e2000000-0000-4000-8000-000000000001') then raise exception 'admin course access denied'; end if;
end $$;
rollback;
