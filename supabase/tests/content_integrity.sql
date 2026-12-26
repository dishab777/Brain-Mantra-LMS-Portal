-- Disposable local database only. No test rows survive this transaction.
begin;
insert into public.courses(id, code, title) values
 ('10000000-0000-4000-8000-000000000001','LOCAL-A','Local A'),
 ('10000000-0000-4000-8000-000000000002','LOCAL-B','Local B');
insert into public.modules(id,course_id,title,position) values
 ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','Local module',1);
insert into public.questions(id,course_id) values
 ('30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001');
insert into public.question_versions(id,question_id,course_id,version,question_type,prompt) values
 ('40000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001',1,'short_answer','Local test');
insert into public.worksheets(id,course_id,title) values
 ('50000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','Local worksheet'),
 ('50000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002','Local worksheet');
insert into public.worksheet_versions(id,worksheet_id,course_id,version,title) values
 ('60000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001',1,'Local worksheet'),
 ('60000000-0000-4000-8000-000000000002','50000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002',1,'Local worksheet');
insert into auth.users(id, raw_user_meta_data) values ('70000000-0000-4000-8000-000000000001', '{}'::jsonb);
do $$ begin
  begin
    insert into public.worksheet_attempts(worksheet_version_id, course_id, student_id) values ('60000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000001');
    raise exception 'draft attempt accepted';
  exception when raise_exception then if sqlerrm <> 'Attempts require a published worksheet version' then raise; end if; end;
  begin
    insert into public.lessons(course_id,module_id,title,position) values ('10000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','wrong course',1);
    raise exception 'cross-course module accepted';
  exception when foreign_key_violation then null; end;
  begin
    insert into public.worksheet_questions(worksheet_version_id,question_version_id,course_id,position,marks) values ('60000000-0000-4000-8000-000000000002','40000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002',1,1);
    raise exception 'cross-course question accepted';
  exception when foreign_key_violation then null; end;
  begin
    update public.question_versions set prompt = 'changed' where id = '40000000-0000-4000-8000-000000000001';
    raise exception 'question revision could be changed';
  exception when raise_exception then if sqlerrm <> 'Question versions are immutable' then raise; end if; end;
end $$;
insert into public.worksheet_questions(worksheet_version_id,question_version_id,course_id,position,marks) values ('60000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001',1,1);
update public.worksheet_versions set published_at = now() where id = '60000000-0000-4000-8000-000000000001';
insert into public.worksheet_attempts(id,worksheet_version_id,course_id,student_id) values ('80000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000001');
update public.worksheet_attempts set submitted_at = now() where id = '80000000-0000-4000-8000-000000000001';
do $$ begin
  begin
    delete from public.worksheet_attempts where id = '80000000-0000-4000-8000-000000000001';
    raise exception 'attempt could be deleted';
  exception when raise_exception then if sqlerrm <> 'Worksheet attempts cannot be deleted' then raise; end if; end;
  begin
    update public.worksheet_attempts set submitted_at = null where id = '80000000-0000-4000-8000-000000000001';
    raise exception 'submitted attempt could be changed';
  exception when raise_exception then if sqlerrm <> 'Submitted attempts are immutable' then raise; end if; end;
  begin
    delete from public.worksheet_questions where worksheet_version_id = '60000000-0000-4000-8000-000000000001';
    raise exception 'published contents could be deleted';
  exception when raise_exception then if sqlerrm <> 'Published worksheet content is immutable' then raise; end if; end;
  begin
    update public.worksheet_versions set title = 'changed' where id = '60000000-0000-4000-8000-000000000001';
    raise exception 'published version could be changed';
  exception when raise_exception then if sqlerrm <> 'Published worksheet versions are immutable' then raise; end if; end;
end $$;
rollback;
