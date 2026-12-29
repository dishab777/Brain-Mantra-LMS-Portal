begin;
do $$ declare a uuid:=gen_random_uuid();c uuid:=gen_random_uuid();v uuid;
begin
insert into auth.users(id) values(a);update public.profiles set role='admin' where id=a;
insert into public.courses(id,title,code) values(c,'rollback',c::text);
perform set_config('request.jwt.claim.sub',a::text,true);
v:=public.admin_build_worksheet(c,'rollback','', '[{"title":"fixture","mode":"practice","presentation":"single","questions":[{"prompt":"fixture","type":"short_answer","marks":1}]}]');
if public.admin_preview(v)#>>'{0,questions,0,prompt}'<>'fixture' then raise exception 'preview';end if;
perform public.admin_publish(v,true);perform public.admin_publish(v,false);
end $$;
rollback;