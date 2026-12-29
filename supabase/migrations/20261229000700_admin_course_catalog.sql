create function public.admin_course_catalog()
returns table(id uuid,title text,code text,status text,description text,updated_at timestamptz,
 enrolled bigint,published_lessons bigint,published_worksheets bigint,cw smallint,inherits_cw boolean)
language plpgsql stable security definer set search_path='' as $$
begin
 if public.current_role() is distinct from 'admin' then raise insufficient_privilege; end if;
 return query
 select c.id,c.title,c.code,c.status::text,c.description,c.updated_at,
 coalesce(e.total,0),coalesce(l.total,0),coalesce(w.total,0),
 coalesce(s.cw_day,k.cw_day,1::smallint),s.cw_day is null
 from public.courses c
 left join public.course_schedule s on s.course_id=c.id
 left join public.academy_settings k on k.id
 left join (select course_id,count(*) total from public.enrollments group by course_id) e on e.course_id=c.id
 left join (select ls.course_id,count(*) total from public.lessons ls join public.modules m on m.id=ls.module_id
            where ls.status='published' and m.status='published' group by ls.course_id) l on l.course_id=c.id
 left join (select ws.course_id,count(*) total from public.worksheets ws left join public.modules m on m.id=ws.module_id
            where ws.status='published' and (m.id is null or m.status='published') and exists(
              select from public.worksheet_versions v where v.worksheet_id=ws.id and v.published_at<=now())
            group by ws.course_id) w on w.course_id=c.id
 order by c.title,c.id;
end $$;
revoke all on function public.admin_course_catalog() from public,anon;
grant execute on function public.admin_course_catalog() to authenticated;
