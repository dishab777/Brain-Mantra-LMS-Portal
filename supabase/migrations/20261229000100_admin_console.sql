alter table public.profiles add constraint supported_role check(role in ('admin','student'));
create or replace function public.is_course_teacher(target_course uuid) returns boolean language sql stable set search_path='' as $$select false$$;
revoke insert,update,delete on public.course_teachers from authenticated;
create function public.admin_students() returns table(id uuid,name text,username text,email text,active boolean,assigned uuid[],submitted bigint)
language plpgsql stable security definer set search_path='' as $$
begin
 if public.current_role() is distinct from 'admin' then raise insufficient_privilege;end if;
 return query select p.id,coalesce(s.student_name,p.full_name),l.username::text,u.email::text,p.is_active,
 array(select e.course_id from public.enrollments e where e.student_id=p.id order by e.course_id),
 (select count(*) from public.worksheet_attempts a where a.student_id=p.id and a.submitted_at is not null)
 from public.profiles p join auth.users u on u.id=p.id left join public.student_profiles s on s.student_id=p.id
 left join student_access.logins l on l.student=p.id where p.role='student' order by 2;
end $$;
create function public.admin_assign_courses(target uuid, expected uuid[], selected uuid[]) returns void
language plpgsql security definer set search_path='' as $$
declare old_ids uuid[]; cid uuid;
begin
 if public.current_role() is distinct from 'admin' then raise insufficient_privilege;end if;
 perform 1 from public.profiles where id=target and role='student' for update;
 if not found then raise exception 'Unknown student';end if;
 old_ids:=array(select course_id from public.enrollments where student_id=target order by course_id);
 if expected is null or selected is null or not(old_ids @> expected and expected @> old_ids) then raise exception 'Assignments changed';end if;
 foreach cid in array selected loop
 if not exists(select from public.courses where id=cid) then raise exception 'Unknown course';end if;
 end loop;
 insert into public.audit_events(actor_id,action,entity_type,entity_id)
 select auth.uid(),'course.removed.'||x,'student',target from unnest(old_ids) x where not(x=any(selected))
 union all select distinct auth.uid(),'course.assigned.'||x,'student',target from unnest(selected) x where not(x=any(old_ids));
 delete from public.enrollments where student_id=target and not(course_id=any(selected));
 insert into public.enrollments(student_id,course_id) select distinct target,x from unnest(selected) x on conflict do nothing;
end $$;
revoke all on function public.admin_students(), public.admin_assign_courses(uuid,uuid[],uuid[]) from public,anon;
grant execute on function public.admin_students(), public.admin_assign_courses(uuid,uuid[],uuid[]) to authenticated;
create function public.admin_marks() returns table(section uuid,question uuid,student uuid,course uuid,worksheet text,prompt text,answer jsonb,possible numeric,earned numeric,feedback text,submitted timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
 if public.current_role() is distinct from 'admin' then raise insufficient_privilege;end if;
 return query select s.id,q.id,a.student_id,a.course_id,v.title,q.prompt,r.answer,e.possible,e.earned,e.feedback,a.submitted_at
 from public.response_evaluations e join public.section_responses r using(section_attempt_id,question_version_id)
 join public.section_attempts s on s.id=e.section_attempt_id join public.worksheet_attempts a on a.id=s.attempt_id
 join public.worksheet_versions v on v.id=a.worksheet_version_id join public.question_versions q on q.id=e.question_version_id
 where a.submitted_at is not null order by a.submitted_at desc;
end $$;
create function public.admin_evaluate(section uuid,question uuid,marks numeric,note text) returns void language plpgsql security definer set search_path='' as $$
begin
 if public.current_role() is distinct from 'admin' then raise insufficient_privilege;end if;
 if marks is null or marks<>round(marks,2) or length(note)>4000 then raise exception 'Invalid grade';end if;
 update public.response_evaluations e set earned=marks,feedback=note,evaluator_id=auth.uid(),evaluated_at=now()
 from public.section_attempts s join public.worksheet_attempts a on a.id=s.attempt_id
 where e.section_attempt_id=section and e.question_version_id=question and s.id=section and a.submitted_at is not null and e.earned is null and marks between 0 and e.possible;
 if not found then raise exception 'Evaluation unavailable';end if;
 insert into public.audit_events(actor_id,action,entity_type,entity_id) values(auth.uid(),'grade.recorded.'||question,'section_attempt',section);
end $$;
revoke all on function public.admin_marks(),public.admin_evaluate(uuid,uuid,numeric,text) from public,anon;
grant execute on function public.admin_marks(),public.admin_evaluate(uuid,uuid,numeric,text) to authenticated;
