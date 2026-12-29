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
insert into public.question_versions(id,question_id,course_id,version,question_type,prompt,answer_key)
 values('a6000000-0000-4000-8000-000000000002','a6000000-0000-4000-8000-000000000001','a2000000-0000-4000-8000-000000000001',2,'numerical','fixture','{"answer":"4"}');
insert into public.worksheet_questions values('a4000000-0000-4000-8000-000000000001','a6000000-0000-4000-8000-000000000002','a2000000-0000-4000-8000-000000000001',2,7);
insert into public.section_questions values('a5000000-0000-4000-8000-000000000001','a4000000-0000-4000-8000-000000000001','a2000000-0000-4000-8000-000000000001','a6000000-0000-4000-8000-000000000002',2,3);
insert into public.worksheet_sections(id,worksheet_version_id,course_id,title,position,mode,presentation,ideal_seconds)
 values('a5000000-0000-4000-8000-000000000002','a4000000-0000-4000-8000-000000000001','a2000000-0000-4000-8000-000000000001','timer',2,'grading','single',1);
insert into public.section_questions values('a5000000-0000-4000-8000-000000000002','a4000000-0000-4000-8000-000000000001','a2000000-0000-4000-8000-000000000001','a6000000-0000-4000-8000-000000000002',1,3);
insert into public.section_questions values('a5000000-0000-4000-8000-000000000002','a4000000-0000-4000-8000-000000000001','a2000000-0000-4000-8000-000000000001','a6000000-0000-4000-8000-000000000001',2);
update public.worksheet_versions set published_at=now() where id='a4000000-0000-4000-8000-000000000001';
set local role authenticated;
set local request.jwt.claim.sub='a1000000-0000-4000-8000-000000000001';
do $$
declare a uuid; s uuid:='a5000000-0000-4000-8000-000000000001'; q uuid:='a6000000-0000-4000-8000-000000000002'; timer uuid:='a5000000-0000-4000-8000-000000000002'; doc jsonb;
begin
 select attempt_id into strict a from public.start_or_resume_worksheet('a4000000-0000-4000-8000-000000000001');
 perform set_config('test.attempt',a::text,true);
 perform public.assessment_action(a,'enter',s);
 perform public.save_worksheet_answer(a,s,'a6000000-0000-4000-8000-000000000001',0,'"text"');
 for i in 1..3 loop
  perform public.save_worksheet_answer(a,s,q,i-1,to_jsonb((i+1)::text));
  perform public.assessment_action(a,'check',s,q,i);
  perform public.assessment_action(a,'check',s,q,i);
 end loop;
 begin perform public.save_worksheet_answer(a,s,q,3,'"5"'); raise exception 'retry bypass'; exception when insufficient_privilege then null; end;
 perform public.assessment_action(a,'submit',s);
 doc:=public.assessment_state(a);
 perform public.assessment_action(a,'submit',s);
 if doc->'timing' is distinct from public.assessment_state(a)->'timing' then raise exception 'bad state'; end if;
 if doc->'timing'->s::text->'items' @> '[{"earned":7},{"earned":null}]' is not true then raise exception 'grading'; end if;
 begin perform public.save_worksheet_answer(a,s,'a6000000-0000-4000-8000-000000000001',1,'"edit"'); raise exception 'edit'; exception when insufficient_privilege then null; end;
 begin perform public.assessment_action(a,'final'); raise exception 'incomplete' using errcode='22000'; exception when sqlstate 'P0001' then null; end;
 perform public.assessment_action(a,'enter',timer);
 for i in 1..3 loop
  perform public.save_worksheet_answer(a,timer,q,i-1,to_jsonb(i::text));
  perform public.assessment_action(a,'check',timer,q,i);
 end loop;
 begin perform public.save_worksheet_answer(a,timer,q,3,'"4"'); raise exception 'third incorrect bypass'; exception when insufficient_privilege then null; end;
 perform pg_sleep(1.05);
 begin perform public.save_worksheet_answer(a,timer,'a6000000-0000-4000-8000-000000000001',0,'"late"'); raise exception 'late blank edit'; exception when insufficient_privilege then null; end;
 begin perform public.save_worksheet_answer(a,timer,q,3,'"4"'); raise exception 'deadline bypass'; exception when insufficient_privilege then null; end;
 doc:=public.assessment_state(a);
 if doc->'timing'->timer::text->'items' @> '[{"attempted":false,"earned":0},{"attempted":true,"earned":0}]' is not true then raise exception 'expired scoring'; end if;
 if doc->'timing'->timer::text->>'end' is null then raise exception 'expiry'; end if;
 perform public.assessment_action(a,'final');
 doc:=public.assessment_state(a);
 perform public.assessment_action(a,'final');
 if doc->>'finished' is null or doc->>'finished' is distinct from public.assessment_state(a)->>'finished' then raise exception 'final'; end if;
end $$;
set local request.jwt.claim.sub='a1000000-0000-4000-8000-000000000002';
do $$ begin
 perform public.assessment_state(current_setting('test.attempt')::uuid);
 raise exception 'cross student';
exception when insufficient_privilege then null; end $$;
reset role;
insert into auth.users(id) values('a1000000-0000-4000-8000-000000000003');
update public.profiles set role='admin' where id='a1000000-0000-4000-8000-000000000003';
set local role authenticated;
set local request.jwt.claim.sub='a1000000-0000-4000-8000-000000000003';
do $$ declare target record;
begin
 select * into strict target from public.admin_marks()
 where student='a1000000-0000-4000-8000-000000000001' and earned is null;
 if not exists(select from public.admin_evaluation_queue(target.course,false) where section=target.section and question=target.question)
 then raise exception 'Pending evaluation missing from course queue';end if;
 perform public.admin_evaluate(target.section,target.question,1,'Rollback feedback');
 if exists(select from public.admin_evaluation_queue(target.course,false) where section=target.section and question=target.question)
 or not exists(select from public.admin_evaluation_queue(target.course,true) where section=target.section and question=target.question and earned=1)
 then raise exception 'Evaluation queue did not reflect grade';end if;
 if not exists(select from public.admin_marks() where section=target.section and question=target.question
 and earned=1 and feedback='Rollback feedback') then raise exception 'Manual evaluation missing';end if;
 begin perform public.admin_evaluate(target.section,target.question,0,'duplicate');raise exception 'Duplicate accepted' using errcode='22000';
 exception when sqlstate 'P0001' then null;end;
end $$;
set local request.jwt.claim.sub='a1000000-0000-4000-8000-000000000001';
do $$ declare a uuid:=current_setting('test.attempt')::uuid;
begin
 if public.assessment_state(a)->'timing'->'a5000000-0000-4000-8000-000000000001'->'items' @> '[{"earned":1,"feedback":"Rollback feedback"}]' is not true
 then raise exception 'Manual marks missing from student scoresheet';end if;
 begin perform public.admin_evaluation_queue(null,true);raise exception 'Student accessed evaluation queue';
 exception when insufficient_privilege then null;end;
 begin perform public.admin_evaluate(gen_random_uuid(),gen_random_uuid(),1,'unauthorized');raise exception 'Student accessed grading';
 exception when insufficient_privilege then null;end;
end $$;
reset role;
update public.profiles set is_active=false where id='a1000000-0000-4000-8000-000000000001';
set local role authenticated;
set local request.jwt.claim.sub='a1000000-0000-4000-8000-000000000001';
do $$ begin
 perform public.assessment_state(current_setting('test.attempt')::uuid);
 raise exception 'inactive owner';
exception when insufficient_privilege then null; end $$;
reset role;
do $$ begin
 if assessment_private.correct('multiple_select','["b","a"]','["a","b"]') is not true
 or assessment_private.correct('fill_blank','" word "','{"answer":"word"}') is not true
 or assessment_private.correct('matching','"x:y"','"x:y"') is not true
 or assessment_private.correct('multiple_choice','"a"','"b"') is not false
 or assessment_private.correct('true_false','false','true') is not false
 or assessment_private.correct('short_answer','"x"','"x"') is not null then raise exception 'objective grading'; end if;
 begin update public.worksheet_versions set passing_percentage=10 where id='a4000000-0000-4000-8000-000000000001';
 raise exception 'version changed' using errcode='22000'; exception when sqlstate 'P0001' then null; end;
end $$;
rollback;
