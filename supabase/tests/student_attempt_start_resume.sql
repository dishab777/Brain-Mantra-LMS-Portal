begin;
insert into auth.users(id, raw_user_meta_data) values
 ('a1000000-0000-4000-8000-000000000001','{}'),
 ('a1000000-0000-4000-8000-000000000002','{}');
insert into public.courses(id, code, title, status) values
 ('a2000000-0000-4000-8000-000000000001','TEMP-ATTEMPT-TEST','Test','published');
insert into public.enrollments(course_id, student_id) values
 ('a2000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000001');
insert into public.worksheets(id,course_id,title,status) values
 ('a3000000-0000-4000-8000-000000000001','a2000000-0000-4000-8000-000000000001','Test','published'),
 ('a3000000-0000-4000-8000-000000000002','a2000000-0000-4000-8000-000000000001','Draft','draft');
insert into public.worksheet_versions(id, worksheet_id, course_id, version, title, published_at) values
 ('a4000000-0000-4000-8000-000000000001','a3000000-0000-4000-8000-000000000001','a2000000-0000-4000-8000-000000000001',1,'Test',now()),
 ('a4000000-0000-4000-8000-000000000002','a3000000-0000-4000-8000-000000000002','a2000000-0000-4000-8000-000000000001',1,'Draft',now());
set local role authenticated;
select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000001',true);
do $$ declare first_id uuid; second_id uuid; begin
 select attempt_id into first_id from public.start_or_resume_worksheet('a4000000-0000-4000-8000-000000000001');
 select attempt_id into second_id from public.start_or_resume_worksheet('a4000000-0000-4000-8000-000000000001');
 if first_id is null or first_id <> second_id then raise exception 'resume failed'; end if;
 if not exists (select 1 from public.student_course_worksheets('a2000000-0000-4000-8000-000000000001') where attempt_id = first_id) then raise exception 'attempt missing from student listing'; end if;
 if (select count(*) from public.student_course_worksheets('a2000000-0000-4000-8000-000000000001')) <> 1 then raise exception 'draft appears in listing'; end if;
 begin perform public.start_or_resume_worksheet('a4000000-0000-4000-8000-000000000002'); raise exception 'draft accessible'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000002',true);
do $$ begin
 if exists (select 1 from public.student_course_worksheets('a2000000-0000-4000-8000-000000000001')) then raise exception 'unassigned student saw worksheet'; end if;
 begin perform public.start_or_resume_worksheet('a4000000-0000-4000-8000-000000000001'); raise exception 'unassigned student allowed'; exception when insufficient_privilege then null; end;
end $$;
reset role;
update public.profiles set is_active = false where id = 'a1000000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000001',true);
do $$ begin
 begin perform public.start_or_resume_worksheet('a4000000-0000-4000-8000-000000000001'); raise exception 'inactive student allowed'; exception when insufficient_privilege then null; end;
end $$;
rollback;
