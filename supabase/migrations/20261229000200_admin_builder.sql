create function public.admin_build_worksheet(course uuid,title text,instructions text,sections jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare w uuid;v uuid;s uuid;q uuid;ver uuid;part jsonb;item jsonb;i int:=0;j int;n int:=0;
begin
 if public.current_role() is distinct from 'admin' then raise insufficient_privilege;end if;
 if length(trim(title)) not between 1 and 180 or jsonb_typeof(sections)<>'array' or jsonb_array_length(sections) not between 1 and 80 then raise exception 'Invalid worksheet';end if;
 insert into public.worksheets(course_id,title,created_by) values(course,title,auth.uid()) returning id into w;
 insert into public.worksheet_versions(worksheet_id,course_id,version,title,instructions) values(w,course,1,title,instructions) returning id into v;
 for part in select value from jsonb_array_elements(sections) loop
 i:=i+1;j:=0;
 insert into public.worksheet_sections(worksheet_version_id,course_id,title,position,mode,presentation,ideal_seconds,required)
 values(v,course,part->>'title',i,part->>'mode',part->>'presentation',(part->>'seconds')::int,coalesce((part->>'required')::boolean,true)) returning id into s;
 if coalesce(jsonb_array_length(part->'questions'),0)=0 then raise exception 'Empty section';end if;
 for item in select value from jsonb_array_elements(part->'questions') loop
 n:=n+1;j:=j+1;
 if nullif(trim(item->>'prompt'),'') is null then raise exception 'Missing question';end if;
 insert into public.questions(course_id,created_by) values(course,auth.uid()) returning id into q;
 insert into public.question_versions(question_id,course_id,version,question_type,prompt,options,answer_key,marks)
 values(q,course,1,(item->>'type')::public.question_type,item->>'prompt',coalesce(item->'options','[]'),coalesce(item->'key','{}'),(item->>'marks')::numeric) returning id into ver;
 insert into public.worksheet_questions values(v,ver,course,n,(item->>'marks')::numeric);
 insert into public.section_questions values(s,v,course,ver,j,(item->>'retries')::smallint);
 end loop;end loop;
 return v;
end $$;
create function public.admin_publish(version_id uuid,visible boolean) returns void language plpgsql security definer set search_path='' as $$
declare w uuid;
begin
 if public.current_role() is distinct from 'admin' then raise insufficient_privilege;end if;
 select worksheet_id into strict w from public.worksheet_versions where id=version_id for update;
 if visible then update public.worksheet_versions set published_at=now() where id=version_id and published_at is null;end if;
 update public.worksheets set status=case when visible then 'published'::public.content_status else 'archived'::public.content_status end where id=w;
 insert into public.audit_events(actor_id,action,entity_type,entity_id) values(auth.uid(),case when visible then 'publish' else 'archive' end,'worksheet',w);
end $$;
create function public.admin_preview(target uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if public.current_role() is distinct from 'admin' then raise insufficient_privilege;end if;
 return (select jsonb_agg(jsonb_build_object('title',s.title,'mode',s.mode,'questions',(select jsonb_agg(jsonb_build_object('prompt',q.prompt,'options',q.options,'marks',q.marks) order by sq.position) from public.section_questions sq join public.question_versions q on q.id=sq.question_version_id where sq.section_id=s.id)) order by s.position) from public.worksheet_sections s where s.worksheet_version_id=target);
end $$;
revoke all on function public.admin_build_worksheet(uuid,text,text,jsonb),public.admin_publish(uuid,boolean),public.admin_preview(uuid) from public,anon;
grant execute on function public.admin_build_worksheet(uuid,text,text,jsonb),public.admin_publish(uuid,boolean),public.admin_preview(uuid) to authenticated;
