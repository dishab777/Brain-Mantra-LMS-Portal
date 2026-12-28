begin;
-- Execute only within an explicit transaction followed by ROLLBACK. Test users
-- and profile changes are temporary; no real account or academic data is touched.
create temporary table bm_auth_test_users (id uuid primary key, app_role public.app_role) on commit drop;
insert into bm_auth_test_users values (gen_random_uuid(), 'student'), (gen_random_uuid(), 'teacher'), (gen_random_uuid(), 'admin');
grant select on bm_auth_test_users to authenticated;
insert into auth.users (id, raw_user_meta_data) select id, '{}'::jsonb from bm_auth_test_users;
update public.profiles p set role = t.app_role from bm_auth_test_users t where p.id = t.id;

set local role authenticated;
select set_config('request.jwt.claim.sub', (select id::text from bm_auth_test_users where app_role = 'student'), true);
do $$ begin
  if public.current_role() <> 'student' then raise exception 'active student role failed'; end if;
  if (select count(*) from public.profiles where id in (select id from bm_auth_test_users)) <> 1 then raise exception 'student profile isolation failed'; end if;
end $$;
select set_config('request.jwt.claim.sub', (select id::text from bm_auth_test_users where app_role = 'teacher'), true);
do $$ begin
  if public.current_role() <> 'teacher' then raise exception 'active teacher role failed'; end if;
  if (select count(*) from public.profiles where id in (select id from bm_auth_test_users)) <> 1 then raise exception 'teacher profile isolation failed'; end if;
  if public.is_course_teacher(gen_random_uuid()) then raise exception 'teacher gained unassigned course'; end if;
end $$;
select set_config('request.jwt.claim.sub', (select id::text from bm_auth_test_users where app_role = 'admin'), true);
do $$ begin
  if public.current_role() <> 'admin' then raise exception 'active admin role failed'; end if;
  if (select count(*) from public.profiles where id in (select id from bm_auth_test_users)) <> 3 then raise exception 'admin profile access failed'; end if;
  update public.profiles set role = 'student' where id = (select auth.uid());
  if found then raise exception 'admin updated own privileges'; end if;
end $$;

reset role;
update public.profiles set is_active = false where id in (select id from bm_auth_test_users);
set local role authenticated;
select set_config('request.jwt.claim.sub', (select id::text from bm_auth_test_users where app_role = 'student'), true);
do $$ begin
  if public.current_role() is not null or (select count(*) from public.profiles) <> 0 then raise exception 'inactive student retained access'; end if;
end $$;
select set_config('request.jwt.claim.sub', (select id::text from bm_auth_test_users where app_role = 'teacher'), true);
do $$ begin
  if public.current_role() is not null or public.is_course_teacher(gen_random_uuid()) or (select count(*) from public.profiles) <> 0 then raise exception 'inactive teacher retained access'; end if;
end $$;
select set_config('request.jwt.claim.sub', (select id::text from bm_auth_test_users where app_role = 'admin'), true);
do $$ begin
  if public.current_role() is not null or (select count(*) from public.profiles) <> 0 then raise exception 'inactive admin retained access'; end if;
end $$;

rollback;
