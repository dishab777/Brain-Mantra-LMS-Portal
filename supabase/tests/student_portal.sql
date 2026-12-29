begin;
insert into auth.users(id,raw_user_meta_data) values
 ('b1000000-0000-4000-8000-000000000001','{}'),('b1000000-0000-4000-8000-000000000002','{}'),
 ('b1000000-0000-4000-8000-000000000003','{}');
update public.profiles set role='admin' where id='b1000000-0000-4000-8000-000000000003';
insert into public.courses(id,code,title,status) values ('b2000000-0000-4000-8000-000000000001','ROLLBACK-ONLY','rollback','published');
insert into public.enrollments(course_id,student_id) values ('b2000000-0000-4000-8000-000000000001','b1000000-0000-4000-8000-000000000001');
insert into public.worksheets(id,course_id,title,status) values ('b3000000-0000-4000-8000-000000000001','b2000000-0000-4000-8000-000000000001','rollback','published');
insert into public.worksheet_versions(id,worksheet_id,course_id,version,title,published_at)
values ('b4000000-0000-4000-8000-000000000001','b3000000-0000-4000-8000-000000000001','b2000000-0000-4000-8000-000000000001',1,'rollback',now());
insert into public.worksheet_dates(version_id,kind,opens_at,due_at) values ('b4000000-0000-4000-8000-000000000001','HW',now()+interval '30 minutes',now()+interval '3 hours');
insert into public.student_schedule(student_id,cw_day) values ('b1000000-0000-4000-8000-000000000001',4);
set local role authenticated;
set local request.jwt.claim.sub='b1000000-0000-4000-8000-000000000003';
insert into public.attendance(course_id,student_id,starts_at,status) values ('b2000000-0000-4000-8000-000000000001','b1000000-0000-4000-8000-000000000001',now(),'present');
insert into public.announcements(course_id,title,message,published_at)
select 'b2000000-0000-4000-8000-000000000001','rollback','rollback',stamp from (values(now()),(null),(now()+interval '1 day')) x(stamp);
set local request.jwt.claim.sub='b1000000-0000-4000-8000-000000000001';
do $$ declare doc jsonb:=public.student_portal(); k text;
begin
 if (select count(*) from public.attendance)<>1 or jsonb_array_length(doc->'posts')<>1 or doc#>>'{schedule,cw}'<>'4' then raise exception 'visibility'; end if;
 if jsonb_array_length(doc->'work')<>1 or not exists(select from jsonb_array_elements(doc->'events') where value->>'key' like 'due:%') then raise exception 'deadline'; end if;
 begin perform public.start_or_resume_worksheet('b4000000-0000-4000-8000-000000000001'); raise exception 'early start'; exception when insufficient_privilege then null; end;
 select value->>'key' into strict k from jsonb_array_elements(doc->'events') where value->>'key' like 'post:%';
 perform set_config('test.k',k,true);
 if public.read_student_events(k) is null then raise exception 'open'; end if;
 perform public.read_student_events(k);
 perform public.read_student_events('all');
 if public.student_portal()->'events' @> '[{"read":false}]' then raise exception 'unread'; end if;
 update public.attendance set status='absent';
 if found then raise exception 'student edited attendance'; end if;
end $$;
set local request.jwt.claim.sub='b1000000-0000-4000-8000-000000000003';
update public.announcements set archived_at=now()
 where course_id='b2000000-0000-4000-8000-000000000001' and published_at<=now();
set local request.jwt.claim.sub='b1000000-0000-4000-8000-000000000001';
do $$ begin
 if exists(select from public.announcements) or public.student_portal()->'posts'<>'[]'
 or public.read_student_events(current_setting('test.k')) is not null then raise exception 'Archived announcement remained visible';end if;
end $$;
set local request.jwt.claim.sub='b1000000-0000-4000-8000-000000000002';
do $$ begin
 if exists(select from public.attendance) or exists(select from public.announcements) or public.read_student_events(current_setting('test.k')) is not null
 or public.student_portal()->'posts'<>'[]' or exists(select from public.student_schedule) then raise exception 'cross student'; end if;
end $$;
reset role;
update public.profiles set is_active=false where id='b1000000-0000-4000-8000-000000000001';
set local role authenticated;
set local request.jwt.claim.sub='b1000000-0000-4000-8000-000000000001';
do $$ begin
 if exists(select from public.attendance) then raise exception 'disabled'; end if;
 perform public.student_portal(); raise exception 'disabled portal';
exception when insufficient_privilege then null; end $$;
rollback;
