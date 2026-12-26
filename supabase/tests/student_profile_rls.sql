-- Run only against a disposable local database after applying migrations.
begin;
grant select on public.profiles to authenticated;
insert into auth.users (id, raw_user_meta_data) values
  ('00000000-0000-4000-8000-000000000001', '{"full_name":"Local Student One"}'),
  ('00000000-0000-4000-8000-000000000002', '{"full_name":"Local Student Two"}');
insert into public.student_profiles (student_id, student_name) values
  ('00000000-0000-4000-8000-000000000001', 'Local Student One'),
  ('00000000-0000-4000-8000-000000000002', 'Local Student Two');
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);
do $$
begin
  if (select count(*) from public.student_profiles) <> 1 then
    raise exception 'student must see only their own profile';
  end if;
  update public.student_profiles set student_name = 'Changed' where student_id = '00000000-0000-4000-8000-000000000002';
  if found then raise exception 'student updated another profile'; end if;
  update public.student_profiles set student_name = 'Updated' where student_id = '00000000-0000-4000-8000-000000000001';
  if not found then raise exception 'student could not update own profile'; end if;
  insert into public.student_profiles (student_id, student_name, city)
  values ('00000000-0000-4000-8000-000000000001', 'Updated', 'Test city')
  on conflict (student_id) do update set city = excluded.city;
  if (select city from public.student_profiles where student_id = '00000000-0000-4000-8000-000000000001') is distinct from 'Test city' then
    raise exception 'profile upsert did not persist for the owner';
  end if;
  update public.profiles set role = 'admin' where id = '00000000-0000-4000-8000-000000000001';
  if found then raise exception 'student changed their own role'; end if;
  update public.profiles set is_active = false where id = '00000000-0000-4000-8000-000000000001';
  if found then raise exception 'student changed their own active status'; end if;
  begin
    update public.student_profiles set student_id = '00000000-0000-4000-8000-000000000002' where student_id = '00000000-0000-4000-8000-000000000001';
    raise exception 'student reassigned profile ownership';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
update public.profiles set is_active = false where id = '00000000-0000-4000-8000-000000000001';
set local role authenticated;
do $$
begin
  if (select count(*) from public.student_profiles) <> 0 then
    raise exception 'deactivated student can still read profile';
  end if;
end $$;
rollback;
