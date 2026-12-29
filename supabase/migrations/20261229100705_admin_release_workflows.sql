
alter table public.resources
  add column module_id uuid,
  add column title text check (char_length(title) between 1 and 160),
  add column description text check (char_length(description) <= 2000),
  add constraint resource_attachment_scope check (lesson_id is null or module_id is null),
  add constraint resource_module_course foreign key (module_id, course_id)
    references public.modules(id, course_id) on delete restrict;

-- Keep the original lesson policy. Course and module files use the same publication and enrollment checks.
create policy "students read course and module resources" on public.resources
for select to authenticated using (
  (select public.current_role()) = 'student'
  and lesson_id is null
  and public.is_enrolled(course_id)
  and exists (select from public.courses c where c.id = resources.course_id and c.status = 'published')
  and (module_id is null or exists (
    select from public.modules m where m.id = resources.module_id and m.course_id = resources.course_id
      and m.status = 'published'
  ))
);

alter policy lesson_download on storage.objects using (
  bucket_id = 'lesson-files' and (
    (select public.current_role()) = 'admin'
    or exists (
      select from public.resources r where r.storage_path = objects.name
        and split_part(objects.name, '/', 1) = r.course_id::text
    )
  )
);

-- Only detach first, then delete the unreferenced blob through Storage.
create policy "admins remove detached lesson files" on storage.objects
for delete to authenticated using (
  bucket_id = 'lesson-files' and (select public.current_role()) = 'admin'
  and not exists (select from public.resources r where r.storage_path = objects.name)
);

create index resources_course_scope on public.resources(course_id, module_id, lesson_id);

create function public.admin_course_roster(target_course uuid, roster_page integer)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if public.current_role() is distinct from 'admin' then raise insufficient_privilege; end if;
  if roster_page is null or roster_page not between 1 and 100000 then raise exception 'Invalid roster page'; end if;
  return (
    with members as materialized (
      select d.id,d.name,d.email,d.username,d.active,e.enrolled_at
      from public.enrollments e join assessment_private.student_directory d on d.id=e.student_id
      where e.course_id=target_course
    ), roster as (
      select m.*,o.cw_day,o.class_start,o.class_end
      from (select * from members order by lower(coalesce(name,email)),id limit 25 offset (roster_page-1)*25) m
      left join public.course_student_schedule o on o.course_id=target_course and o.student_id=m.id
    )
    select jsonb_build_object('total',(select count(*) from members),
      'rows',coalesce((select jsonb_agg(to_jsonb(r) order by lower(coalesce(r.name,r.email)),r.id) from roster r),'[]'))
  );
end $$;

create function public.admin_course_student(target_student uuid)
returns table(id uuid,name text,email text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if public.current_role() is distinct from 'admin' then raise insufficient_privilege; end if;
  return query select d.id,d.name,d.email from assessment_private.student_directory d where d.id=target_student;
end $$;

revoke all on function public.admin_course_roster(uuid,integer),public.admin_course_student(uuid) from public,anon;
grant execute on function public.admin_course_roster(uuid,integer),public.admin_course_student(uuid) to authenticated;

-- Keep evaluation feedback on the existing attempt-owner read path.
create or replace function public.assessment_state(aid uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare a public.worksheet_attempts:=assessment_private.access_attempt(aid); doc jsonb; st public.section_attempts;
begin
 if a.submitted_at is null then
  for st in select * from public.section_attempts where attempt_id=aid and submitted_at is null
   and locked_at is null and deadline_at<=clock_timestamp() loop
   perform assessment_private.finish_section(st);
  end loop;
 end if;
 doc:=assessment_private.read_sheet(aid);
 return doc || jsonb_build_object('now',clock_timestamp(),'finished',a.submitted_at,'threshold',a.pass_threshold,
 'timing',(select jsonb_object_agg(s.id,jsonb_build_object('mode',s.mode,'ideal',s.ideal_seconds,'required',s.required,
 'start',sa.started_at,'end',sa.submitted_at,'deadline',sa.deadline_at,'blocked',sa.locked_at is not null,
 'items',coalesce((select jsonb_agg(jsonb_build_object('earned',e.earned,'possible',e.possible,'attempted',e.attempted,'feedback',case when a.submitted_at is not null then e.feedback end) order by sq.position)
 from public.response_evaluations e join public.section_questions sq on sq.section_id=s.id and sq.question_version_id=e.question_version_id where e.section_attempt_id=sa.id),'[]'),
 'trials',(select jsonb_object_agg(sq.question_version_id,jsonb_build_object('limit',sq.retry_limit,'count',x.n,'correct',x.ok))
 from public.section_questions sq cross join lateral (select count(*) n,bool_or(t.is_correct) ok from public.response_trials t
 where t.section_attempt_id=sa.id and t.question_version_id=sq.question_version_id) x
 where sq.section_id=s.id and sq.retry_limit is not null)))
 from public.worksheet_sections s left join public.section_attempts sa on sa.section_id=s.id and sa.attempt_id=aid
 where s.worksheet_version_id=a.worksheet_version_id));
end $$;


create function public.admin_evaluation_queue(target_course uuid, include_graded boolean)
returns table(section uuid,question uuid,student_name text,worksheet text,prompt text,
  answer jsonb,possible numeric,earned numeric,feedback text,submitted timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if public.current_role() is distinct from 'admin' then raise insufficient_privilege; end if;
  return query
    select s.id,q.id,coalesce(d.name,d.email),v.title,q.prompt,r.answer,e.possible,e.earned,e.feedback,a.submitted_at
    from public.response_evaluations e
    join public.section_responses r using(section_attempt_id,question_version_id)
    join public.section_attempts s on s.id=e.section_attempt_id
    join public.worksheet_attempts a on a.id=s.attempt_id
    join public.worksheet_versions v on v.id=a.worksheet_version_id
    join public.question_versions q on q.id=e.question_version_id
    join assessment_private.student_directory d on d.id=a.student_id
    where a.submitted_at is not null and (target_course is null or a.course_id=target_course)
      and (e.earned is null or (include_graded and e.evaluator_id is not null))
    order by a.submitted_at desc,s.id,q.id;
end $$;
revoke all on function public.admin_evaluation_queue(uuid,boolean) from public,anon;
grant execute on function public.admin_evaluation_queue(uuid,boolean) to authenticated;

alter table public.announcements add column archived_at timestamptz;
alter policy announcements_students on public.announcements using (
  public.current_role()='student' and archived_at is null
  and published_at<=now() and (expires_at is null or expires_at>now())
  and (course_id is null or (
    public.is_enrolled(course_id) and exists (select from public.courses where id=course_id and status='published')
  ))
);

-- The portal assembles announcements and notifications under a definer.
create or replace function public.student_portal() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid();
begin
 if public.current_role() is distinct from 'student' then raise insufficient_privilege; end if;
 return (
 with work as materialized (
 select c.id course,c.title course_name,v.id,v.title,case when a.id is not null or availability.reason is null then v.instructions end instructions, availability.reason unavailable,v.published_at,d.kind,d.opens_at,d.due_at,d.updated_at,
 a.started_at,a.submitted_at,a.pass_threshold,marks.items,marks.evaluated
 from public.enrollments e join public.courses c on c.id=e.course_id
 cross join lateral public.student_course_worksheets(c.id) listing
 join public.worksheet_versions v on v.id=listing.version_id
 left join public.worksheet_dates d on d.version_id=v.id
 left join public.worksheet_attempts a on a.id=listing.attempt_id and a.student_id=uid
 cross join lateral (select assessment_private.worksheet_schedule_status(uid,c.id,d.kind,d.opens_at,d.due_at,statement_timestamp()) reason) availability
 left join lateral (
 select jsonb_agg(jsonb_build_object('earned',r.earned,'possible',r.possible)) items,max(r.evaluated_at) evaluated
 from public.section_attempts s join public.response_evaluations r on r.section_attempt_id=s.id
 where s.attempt_id=a.id and a.submitted_at is not null
 ) marks on true
 where e.student_id=uid and c.status='published' and v.published_at<=now()
 ), posts as materialized (
 select p.id,p.title,p.message,p.published_at,p.pinned,p.link,c.title course_name,u.full_name author
 from public.announcements p left join public.courses c on c.id=p.course_id join public.profiles u on u.id=p.author_id
 where p.archived_at is null and p.published_at<=now() and (p.expires_at is null or p.expires_at>now())
 and (p.course_id is null or (c.status='published' and public.is_enrolled(p.course_id)))
 ), events(key,label,at_time,path) as (
 select 'post:'||id,'Announcement · '||title,published_at,'/announcements#post-'||id from posts
 union all
 select ev.kind||':'||w.id||':'||extract(epoch from stamp),caption||' · '||w.title,stamp,
 '/courses/'||course||'/worksheets/'||w.id from work w
 cross join lateral (values
 ('published','New worksheet',published_at),
 ('due','Deadline reminder',case when due_at is not null and (submitted_at is null or submitted_at>=greatest(due_at-interval '24 hours',published_at,updated_at)) then greatest(due_at-interval '24 hours',published_at,updated_at) end),
 ('submitted','Submission received',submitted_at),
 ('result',case when evaluated is null then 'Result available' else 'Administrator evaluation complete' end,
 case when items is not null and not items @> '[{"earned":null}]' then coalesce(evaluated,submitted_at) end)
 ) ev(kind,caption,stamp)
 where stamp<=statement_timestamp() and (ev.kind<>'due' or due_at is not null)
 union all
 select 'schedule:'||id,'Schedule updated',changed_at,'/schedule' from public.schedule_changes
 where (student_id=uid or student_id is null) and changed_at>=(select created_at from public.profiles where id=uid)
 )
 select jsonb_build_object('now',now(),'work',coalesce((select jsonb_agg(work order by due_at,published_at desc) from work),'[]'),
 'posts',coalesce((select jsonb_agg(posts order by pinned desc,published_at desc) from posts),'[]'),
 'events',coalesce((select jsonb_agg(jsonb_build_object('key',key,'label',label,'date',at_time,'path',path,'read',r.read_at is not null)
 order by at_time desc,key) from events left join public.notification_reads r on r.student_id=uid and r.event_key=key),'[]'),
 'course_schedules',coalesce((select jsonb_agg(jsonb_build_object(
 'course',c.id,'title',c.title,'cw',effective.cw,'rest',effective.rest,'start',effective.class_start,'end',effective.class_end,'zone','Asia/Kolkata') order by c.title)
 from public.enrollments e join public.courses c on c.id=e.course_id
 cross join lateral assessment_private.effective_course_schedule(uid,c.id) effective
 where e.student_id=uid and c.status='published'),'[]'),
 'schedule',(select jsonb_build_object('cw',coalesce(s.cw_day,k.cw_day),
 'rest',coalesce(s.hw_rest_day,case when k.hw_rest_day=k.cw_day then s.cw_day end,k.hw_rest_day),
 'start',s.class_start,'end',s.class_end,'zone',k.timezone)
 from public.academy_settings k left join public.student_schedule s on s.student_id=uid))
 );
end $$;
