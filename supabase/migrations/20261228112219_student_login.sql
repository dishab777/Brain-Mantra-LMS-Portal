create schema student_access;
revoke all on schema student_access from public, anon, authenticated;
create table student_access.logins (
  student uuid primary key references public.profiles(id) on delete cascade,
  username text unique not null default ('bm'||substr(replace(gen_random_uuid()::text,'-',''),1,12)),
  welcomed boolean not null default false
);
alter table student_access.logins enable row level security;

create function student_access.provision() returns trigger language plpgsql security definer set search_path='' as $$
begin
  loop
    insert into student_access.logins(student) values(new.id) on conflict do nothing;
    exit when exists(select from student_access.logins where student=new.id);
  end loop;
  return new;
end $$;
create trigger student_login after insert or update of role on public.profiles
for each row when (new.role='student') execute function student_access.provision();
insert into student_access.logins(student) select id from public.profiles where role='student';

-- Auth remains the sole authority for whether a password exists.
create function public.my_student_login(claim_welcome boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare name text; ready boolean; show_popup boolean:=false;
begin
  select l.username,coalesce(u.encrypted_password,'')<>''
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

create table student_access.limits (
  bucket text primary key, expires timestamptz not null, hits integer not null
);
alter table student_access.limits enable row level security;
create index login_expiry on student_access.limits(expires);
create function public.student_login_limit(scope text, subject text) returns boolean
language plpgsql security definer set search_path='' as $$
declare n int;
begin
  if scope not in ('login','network','reset','change') or length(subject)>256 then raise invalid_parameter_value; end if;
  delete from student_access.limits where expires<=now();
  insert into student_access.limits as l values(scope||':'||subject,now()+interval '10 minutes',1)
    on conflict(bucket) do update set hits=l.hits+1 returning hits into n;
  return n<=case scope when 'network' then 40 when 'reset' then 3 else 8 end;
end $$;
create function public.resolve_student_login(handle text)
returns table(student uuid, email text) language sql stable security definer set search_path='' as $$
  select p.id,u.email::text from student_access.logins l join public.profiles p on p.id=l.student
  join auth.users u on u.id=p.id where l.username=handle and p.role='student' and p.is_active
    and u.email_confirmed_at is not null and coalesce(u.encrypted_password,'')<>'';
$$;
revoke all on function public.student_login_limit(text,text),public.resolve_student_login(text) from public,anon,authenticated;
grant execute on function public.student_login_limit(text,text),public.resolve_student_login(text) to service_role;