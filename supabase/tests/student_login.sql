begin;
insert into auth.users(id,raw_user_meta_data)
select gen_random_uuid(),'{}'::jsonb from generate_series(1,100);
do $$ begin
 if exists(select from public.profiles p left join student_access.logins l on p.id=l.student
 where p.role='student' and l.username is null) then raise exception 'missing login'; end if;
 if has_function_privilege('authenticated','public.resolve_student_login(text)','execute')
 or has_function_privilege('anon','public.my_student_login(boolean)','execute')
 then raise exception 'incorrect grants'; end if;
 for i in 1..9 loop
 if public.student_login_limit('login','fixture') is distinct from (i<=8) then raise exception 'limit'; end if;
 end loop;
end $$;
insert into auth.users(id,raw_user_meta_data) values ('f1000000-0000-4000-8000-000000000001','{}');
set local role authenticated;
set local request.jwt.claim.sub='f1000000-0000-4000-8000-000000000001';
do $$ declare a jsonb:=public.my_student_login(true); b jsonb:=public.my_student_login(true);
begin
 if a->>'welcome'<>'true' or b->>'welcome'<>'false' or a->>'username'<>b->>'username' then raise exception 'welcome'; end if;
end $$;
reset role;
update public.profiles set is_active=false where id='f1000000-0000-4000-8000-000000000001';
set local role authenticated;
do $$ begin
 perform public.my_student_login(false);
 raise exception 'inactive';
exception when insufficient_privilege then null; end $$;
rollback;
