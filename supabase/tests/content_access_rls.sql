begin;
-- Isolated test data; wrap this script and the candidate migration in a transaction
-- and always ROLLBACK. Do not run against a database containing these test IDs.
insert into auth.users(id, raw_user_meta_data) values
 ('91000000-0000-4000-8000-000000000001','{}'::jsonb),
 ('91000000-0000-4000-8000-000000000002','{}'::jsonb),
 ('91000000-0000-4000-8000-000000000003','{}'::jsonb);
update public.profiles set role='teacher' where id='91000000-0000-4000-8000-000000000003';
insert into public.courses(id,code,title,status) values
 ('92000000-0000-4000-8000-000000000001','RLS-TEST-A','RLS test A','published'),
 ('92000000-0000-4000-8000-000000000002','RLS-TEST-B','RLS test B','published');
insert into public.enrollments(course_id,student_id) values
 ('92000000-0000-4000-8000-000000000001','91000000-0000-4000-8000-000000000001'),
 ('92000000-0000-4000-8000-000000000002','91000000-0000-4000-8000-000000000002');
insert into public.course_teachers(course_id,teacher_id) values
 ('92000000-0000-4000-8000-000000000001','91000000-0000-4000-8000-000000000003');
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

set local role authenticated;
select set_config('request.jwt.claim.sub','91000000-0000-4000-8000-000000000001',true);
insert into public.lesson_completions(lesson_id) values('94000000-0000-4000-8000-000000000001');
do $$ begin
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
  if exists(select 1 from public.modules where id='93000000-0000-4000-8000-000000000001') then raise exception 'student read module from archived course'; end if;
  if exists(select 1 from public.lessons where id='94000000-0000-4000-8000-000000000001') then raise exception 'student read lesson from archived course'; end if;
end $$;
reset role;
update public.courses set status='published' where id='92000000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claim.sub','91000000-0000-4000-8000-000000000003',true);
do $$ begin
  if (select count(*) from public.modules where id in ('93000000-0000-4000-8000-000000000001','93000000-0000-4000-8000-000000000002','93000000-0000-4000-8000-000000000003')) <> 2 then raise exception 'teacher course isolation failed'; end if;
  if not exists(select 1 from public.question_versions where id='96000000-0000-4000-8000-000000000001') then raise exception 'assigned teacher cannot access question'; end if;
end $$;
reset role;
update public.profiles set is_active=false where id='91000000-0000-4000-8000-000000000003';
set local role authenticated;
do $$ begin
  if exists(select 1 from public.modules where id='93000000-0000-4000-8000-000000000001') then raise exception 'inactive teacher retained module access'; end if;
end $$;

rollback;
