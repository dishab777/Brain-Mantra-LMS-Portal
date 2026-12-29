begin;
do $$ declare a uuid:=gen_random_uuid(); s uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); d uuid:=gen_random_uuid();empty uuid[]:='{}';
begin
 insert into auth.users(id) values(a),(s);
 update public.profiles set role='admin' where id=a;
 insert into public.courses(id,code,title) values(c,c::text,'transactional fixture'),(d,d::text,'transactional fixture');
 perform set_config('request.jwt.claim.sub',a::text,true);
 perform public.admin_assign_courses(s,empty,array[c,d,c]);
 if (select cardinality(assigned) from public.admin_students() where id=s)<>2 then raise exception 'multi failed';end if;
 perform public.admin_assign_courses(s,array[c,d],array[d]);
 begin perform public.admin_assign_courses(s,array[d],array[c,gen_random_uuid()]);raise exception 'atomic' using errcode='22000';exception when sqlstate 'P0001' then null;end;
 if (select assigned from public.admin_students() where id=s)<>array[d] then raise exception 'remove failed';end if;
 perform set_config('request.jwt.claim.sub',s::text,true);
 begin perform public.admin_assign_courses(s,array[d],array[c]);raise exception 'student bypass';exception when insufficient_privilege then null;end;
end $$;
rollback;
