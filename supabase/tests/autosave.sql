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
 ('a4000000-0000-4000-8000-000000000001','a3000000-0000-4000-8000-000000000001','a2000000-0000-4000-8000-000000000001',1,'Test',null),
 ('a4000000-0000-4000-8000-000000000002','a3000000-0000-4000-8000-000000000002','a2000000-0000-4000-8000-000000000001',1,'Draft',now());
insert into public.questions(id,course_id) values('a6000000-0000-4000-8000-000000000001','a2000000-0000-4000-8000-000000000001');
insert into public.question_versions(id,question_id,course_id,version,question_type,prompt)
 values('a6000000-0000-4000-8000-000000000001','a6000000-0000-4000-8000-000000000001','a2000000-0000-4000-8000-000000000001',1,'short_answer','fixture');
insert into public.worksheet_questions values('a4000000-0000-4000-8000-000000000001','a6000000-0000-4000-8000-000000000001','a2000000-0000-4000-8000-000000000001',1,1);
insert into public.worksheet_sections(id,worksheet_version_id,course_id,title,position,mode,presentation)
 values('a5000000-0000-4000-8000-000000000001','a4000000-0000-4000-8000-000000000001','a2000000-0000-4000-8000-000000000001','fixture',1,'practice','single');
insert into public.section_questions values('a5000000-0000-4000-8000-000000000001','a4000000-0000-4000-8000-000000000001','a2000000-0000-4000-8000-000000000001','a6000000-0000-4000-8000-000000000001',1);
update public.worksheet_versions set published_at=now() where id='a4000000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000001',true);
do $$
declare a uuid; s uuid:='a5000000-0000-4000-8000-000000000001'; q uuid:='a6000000-0000-4000-8000-000000000001'; doc jsonb;
begin
 select attempt_id into strict a from public.start_or_resume_worksheet('a4000000-0000-4000-8000-000000000001');
 perform set_config('test.aid',a::text,true);
 for i in 1..2 loop
  if public.save_worksheet_answer(a,s,q,i-1,to_jsonb(i::text)) is distinct from i::bigint then raise exception 'save'; end if;
  select attempt_id into strict a from public.start_or_resume_worksheet('a4000000-0000-4000-8000-000000000001');
  doc:=public.load_worksheet_answers(a);
  if doc#>>'{sections,0,questions,0,answer}' is distinct from i::text or doc::text like '%answer_key%' then raise exception 'restore'; end if;
 end loop;
 perform public.save_worksheet_answer(a,s,q,1,'"2"');
 begin perform public.save_worksheet_answer(a,s,q,0,'"stale"'); raise exception 'accepted stale' using errcode='22000'; exception when sqlstate 'P0001' then null; end;
 begin perform public.save_worksheet_answer(a,q,q,2,'"bad"'); raise exception 'wrong section'; exception when insufficient_privilege then null; end;
 begin perform public.save_worksheet_answer(a,s,s,2,'"bad"'); raise exception 'wrong question'; exception when insufficient_privilege then null; end;
 begin perform public.save_worksheet_answer(a,s,q,2,'{}'); raise exception 'wrong type'; exception when invalid_parameter_value then null; end;
end $$;
reset role;
create function pg_temp.denied(check_read boolean) returns void language plpgsql as $$
declare a uuid:=current_setting('test.aid')::uuid;
begin
 if check_read then
  begin perform public.load_worksheet_answers(a); raise exception 'read allowed'; exception when insufficient_privilege then null; end;
 end if;
 begin perform public.save_worksheet_answer(a,'a5000000-0000-4000-8000-000000000001','a6000000-0000-4000-8000-000000000001',2,'"bad"'); raise exception 'write allowed'; exception when insufficient_privilege then null; end;
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000002',true);
select pg_temp.denied(true);
reset role;
update public.profiles set is_active=false where id='a1000000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000001',true);
select pg_temp.denied(true);
reset role;
update public.profiles set is_active=true where id='a1000000-0000-4000-8000-000000000001';
update public.section_attempts set locked_at=clock_timestamp() where section_id='a5000000-0000-4000-8000-000000000001';
set local role authenticated;
select pg_temp.denied(false);
reset role;
update public.section_attempts set locked_at=null, submitted_at=clock_timestamp() where section_id='a5000000-0000-4000-8000-000000000001';
set local role authenticated;
select pg_temp.denied(false);
reset role;
update public.worksheet_attempts set submitted_at=clock_timestamp() where id=current_setting('test.aid')::uuid;
set local role authenticated;
select pg_temp.denied(true);
rollback;
