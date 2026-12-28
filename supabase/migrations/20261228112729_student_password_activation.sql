-- Auth may generate a random password even for students who never set one.
alter table student_access.logins add column enabled boolean not null default false;
create function public.enable_student_password(target uuid) returns boolean
language plpgsql security definer set search_path='' as $$
begin
  update student_access.logins set enabled=true,welcomed=true where student=target and exists
    (select from public.profiles p join auth.users u on u.id=p.id where p.id=target
     and p.is_active and p.role='student' and coalesce(u.encrypted_password,'')<>'');
  return found;
end $$;
revoke all on function public.enable_student_password(uuid) from public,anon,authenticated;
grant execute on function public.enable_student_password(uuid) to service_role;
create or replace function public.my_student_login(claim_welcome boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare name text; ready boolean; show_popup boolean:=false;
begin
  select l.username,l.enabled and coalesce(u.encrypted_password,'')<>''
    into name,ready from student_access.logins l join public.profiles p on p.id=l.student
    join auth.users u on u.id=p.id
    where p.id=auth.uid() and p.is_active and p.role='student';
  if not found then raise insufficient_privilege; end if;
  if claim_welcome and not ready then
    update student_access.logins set welcomed=true where student=auth.uid() and not welcomed;
    show_popup:=found;
  end if;
  return jsonb_build_object('username',name,'ready',ready,'welcome',show_popup);
end $$;
revoke all on function public.my_student_login(boolean) from public,anon;
grant execute on function public.my_student_login(boolean) to authenticated;

create or replace function public.resolve_student_login(handle text)
returns table(student uuid, email text) language sql stable security definer set search_path='' as $$
  select p.id,u.email::text from student_access.logins l join public.profiles p on p.id=l.student
  join auth.users u on u.id=p.id where l.username=handle and p.role='student' and p.is_active
    and u.email_confirmed_at is not null and l.enabled and coalesce(u.encrypted_password,'')<>'';
$$;
