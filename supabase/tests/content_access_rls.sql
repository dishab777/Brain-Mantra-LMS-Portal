begin;
-- Isolated test data; wrap this script and the candidate migration in a transaction
-- and always ROLLBACK. Do not run against a database containing these test IDs.
insert into auth.users(id, raw_user_meta_data) values
 ('91000000-0000-4000-8000-000000000001','{}'::jsonb),
 ('91000000-0000-4000-8000-000000000002','{}'::jsonb),
 ('91000000-0000-4000-8000-000000000003','{}'::jsonb);
update public.profiles set role='admin' where id='91000000-0000-4000-8000-000000000003';
insert into public.courses(id,code,title,status) values
 ('92000000-0000-4000-8000-000000000001','RLS-TEST-A','RLS test A','published'),
 ('92000000-0000-4000-8000-000000000002','RLS-TEST-B','RLS test B','published');
insert into public.enrollments(course_id,student_id) values
 ('92000000-0000-4000-8000-000000000001','91000000-0000-4000-8000-000000000001'),
 ('92000000-0000-4000-8000-000000000002','91000000-0000-4000-8000-000000000002');
insert into public.modules(id,course_id,title,position,status) values
 ('93000000-0000-4000-8000-000000000001','92000000-0000-4000-8000-000000000001','Published',1,'published'),
 ('93000000-0000-4000-8000-000000000002','92000000-0000-4000-8000-000000000001','Draft',2,'draft'),
 ('93000000-0000-4000-8000-000000000003','92000000-0000-4000-8000-000000000002','Other course',1,'published');
insert into public.lessons(id,course_id,module_id,title,position,status) values
 ('94000000-0000-4000-8000-000000000001','92000000-0000-4000-8000-000000000001','93000000-0000-4000-8000-000000000001','Published',1,'published'),
 ('94000000-0000-4000-8000-000000000002','92000000-0000-4000-8000-000000000001','93000000-0000-4000-8000-000000000001','Draft',2,'draft'),
 ('94000000-0000-4000-8000-000000000003','92000000-0000-4000-8000-000000000002','93000000-0000-4000-8000-000000000003','Other course',1,'published');
insert into public.questions(id,course_id) values ('95000000-0000-4000-8000-000000000001','92000000-0000-4000-8000-000000000001');
insert into public.question_versions(id,question_id,course_id,version,question_type,prompt,answer_key) values
 ('96000000-0000-4000-8000-000000000001','95000000-0000-4000-8000-000000000001','92000000-0000-4000-8000-000000000001',1,'short_answer','RLS test','{}'::jsonb);

insert into public.resources(course_id,lesson_id,storage_path,file_name,mime_type,byte_size)
values ('92000000-0000-4000-8000-000000000001','94000000-0000-4000-8000-000000000001',
 '92000000-0000-4000-8000-000000000001/rollback.csv','rollback.csv','text/csv',1),
 ('92000000-0000-4000-8000-000000000002','94000000-0000-4000-8000-000000000003',
 '92000000-0000-4000-8000-000000000002/rollback.csv','rollback.csv','text/csv',1);
insert into public.resources(course_id,module_id,title,storage_path,file_name,mime_type,byte_size) values
 ('92000000-0000-4000-8000-000000000001',null,'Course file','92000000-0000-4000-8000-000000000001/course.csv','course.csv','text/csv',1),
 ('92000000-0000-4000-8000-000000000001','93000000-0000-4000-8000-000000000001','Module file',
 '92000000-0000-4000-8000-000000000001/module.csv','module.csv','text/csv',1),
 ('92000000-0000-4000-8000-000000000001','93000000-0000-4000-8000-000000000002','Draft file',
 '92000000-0000-4000-8000-000000000001/draft.csv','draft.csv','text/csv',1);
insert into storage.objects(bucket_id,name) values
 ('lesson-files','92000000-0000-4000-8000-000000000001/course.csv'),
 ('lesson-files','92000000-0000-4000-8000-000000000001/module.csv'),
 ('lesson-files','92000000-0000-4000-8000-000000000001/draft.csv'),
 ('lesson-files','92000000-0000-4000-8000-000000000001/detached.csv'),
 ('lesson-files','92000000-0000-4000-8000-000000000001/rollback.csv'),
 ('lesson-files','92000000-0000-4000-8000-000000000002/rollback.csv');

set local role authenticated;
select set_config('request.jwt.claim.sub','91000000-0000-4000-8000-000000000001',true);
insert into public.lesson_completions(lesson_id) values('94000000-0000-4000-8000-000000000001');
do $$ begin
  if (select count(*) from storage.objects where bucket_id='lesson-files' and name like '%/rollback.csv')<>1 then raise exception 'Student storage isolation failed';end if;
  if (select count(*) from storage.objects where bucket_id='lesson-files'
    and name like '92000000-0000-4000-8000-000000000001/%') <> 3 then raise exception 'Scoped storage visibility failed'; end if;
  begin
    perform public.admin_course_roster('92000000-0000-4000-8000-000000000001',1);
    raise exception 'Student accessed roster';
  exception when insufficient_privilege then null; end;
  if (select count(*) from public.lesson_completions)<>1 then raise exception 'completion missing'; end if;
  begin insert into public.lesson_completions(lesson_id) values('94000000-0000-4000-8000-000000000003');
    raise exception 'completion bypass'; exception when insufficient_privilege then null; end;
  if (select count(*) from public.modules where id in ('93000000-0000-4000-8000-000000000001','93000000-0000-4000-8000-000000000002','93000000-0000-4000-8000-000000000003')) <> 1 then raise exception 'student module isolation failed'; end if;
  if (select count(*) from public.lessons where id in ('94000000-0000-4000-8000-000000000001','94000000-0000-4000-8000-000000000002','94000000-0000-4000-8000-000000000003')) <> 1 then raise exception 'student lesson isolation failed'; end if;
  if exists(select 1 from public.question_versions where id='96000000-0000-4000-8000-000000000001') then raise exception 'student read answer key'; end if;
end $$;
reset role;
update public.courses set status='archived' where id='92000000-0000-4000-8000-000000000001';
set local role authenticated;
do $$ begin
  if exists(select from storage.objects where bucket_id='lesson-files' and name like '%/rollback.csv') then raise exception 'Resource exposed after archive';end if;
  if exists(select 1 from public.modules where id='93000000-0000-4000-8000-000000000001') then raise exception 'student read module from archived course'; end if;
  if exists(select 1 from public.lessons where id='94000000-0000-4000-8000-000000000001') then raise exception 'student read lesson from archived course'; end if;
end $$;
reset role;
update public.courses set status='published' where id='92000000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claim.sub','91000000-0000-4000-8000-000000000003',true);
do $$ begin
  if (select count(*) from public.modules where id in ('93000000-0000-4000-8000-000000000001','93000000-0000-4000-8000-000000000002','93000000-0000-4000-8000-000000000003')) <> 3 then raise exception 'admin course access failed'; end if;
  if (public.admin_course_roster('92000000-0000-4000-8000-000000000001',1)->>'total')::integer <> 1
    or jsonb_array_length(public.admin_course_roster('92000000-0000-4000-8000-000000000001',2)->'rows') <> 0
    then raise exception 'Course roster did not scope or page correctly'; end if;
  if not exists(select from storage.objects where name='92000000-0000-4000-8000-000000000001/detached.csv')
    then raise exception 'Admin cannot read detached objects for cleanup'; end if;
  if not exists(select from pg_policies where schemaname='storage' and tablename='objects'
    and policyname='admins remove detached lesson files' and qual like '%NOT (EXISTS%')
    then raise exception 'Detached-file cleanup policy missing'; end if;
  if not exists(select 1 from public.question_versions where id='96000000-0000-4000-8000-000000000001') then raise exception 'admin cannot access question'; end if;
end $$;
reset role;
update public.profiles set is_active=false where id='91000000-0000-4000-8000-000000000003';
set local role authenticated;
do $$ begin
  if exists(select 1 from public.modules where id='93000000-0000-4000-8000-000000000001') then raise exception 'inactive admin retained module access'; end if;
end $$;

rollback;
