create table public.course_schedule (
 course_id uuid primary key references public.courses(id) on delete cascade,
 cw_day smallint check(cw_day between 0 and 6),
 class_start time, class_end time,
 check((class_start is null and class_end is null) or
       (class_start is not null and class_end is not null and class_start<class_end))
);
create table public.course_student_schedule (
 course_id uuid references public.courses(id) on delete cascade,
 student_id uuid references public.profiles(id),
 cw_day smallint check(cw_day between 0 and 6),
 hw_rest_day smallint check(hw_rest_day between 0 and 6),
 class_start time, class_end time,
 primary key(course_id,student_id),
 check((class_start is null and class_end is null) or
       (class_start is not null and class_end is not null and class_start<class_end))
);
alter table public.course_schedule enable row level security;
alter table public.course_student_schedule enable row level security;
revoke all on public.course_schedule,public.course_student_schedule from public,anon,authenticated;
grant select,insert,update,delete on public.course_schedule,public.course_student_schedule to authenticated;
create policy course_schedule_admin on public.course_schedule for all to authenticated
 using(public.current_role()='admin') with check(public.current_role()='admin');
create policy course_student_schedule_admin on public.course_student_schedule for all to authenticated
 using(public.current_role()='admin')
 with check(public.current_role()='admin' and exists(
   select from public.enrollments e where e.course_id=course_student_schedule.course_id
   and e.student_id=course_student_schedule.student_id));

create function assessment_private.effective_course_schedule(student uuid, course uuid)
returns table(cw smallint,rest smallint,class_start time,class_end time)
language sql stable set search_path='' as $$
 select chosen.cw_day,
 coalesce(overrides.hw_rest_day,legacy.hw_rest_day,
   case when settings.hw_rest_day<>settings.cw_day then settings.hw_rest_day end, chosen.cw_day),
 coalesce(overrides.class_start,configured.class_start,legacy.class_start),
 coalesce(overrides.class_end,configured.class_end,legacy.class_end)
 from public.academy_settings settings
 left join public.course_schedule configured on configured.course_id=course
 left join public.student_schedule legacy on legacy.student_id=student
 left join public.course_student_schedule overrides on overrides.student_id=student and overrides.course_id=course
 cross join lateral (select coalesce(overrides.cw_day,configured.cw_day,legacy.cw_day,settings.cw_day,1::smallint) as cw_day) chosen
$$;

create function assessment_private.worksheet_schedule_status(
 student uuid,course uuid,kind text,opens timestamptz,due timestamptz,at_time timestamptz
) returns text language sql stable set search_path='' as $$
 select case
 when due<=at_time then 'Deadline passed'
 when opens>at_time then 'Opening time has not arrived'
 when kind='CW' and local_day<>schedule.cw then 'Available on this course’s CW day'
 when kind='CW' and schedule.class_start is not null
   and (local_time<schedule.class_start or local_time>=schedule.class_end) then 'Available during assigned class hours'
 when kind='HW' and local_day=schedule.rest then 'Homework rest day'
 end
 from assessment_private.effective_course_schedule(student,course) schedule
 cross join lateral (select extract(dow from at_time at time zone 'Asia/Kolkata') local_day,
  (at_time at time zone 'Asia/Kolkata')::time local_time) clock
$$;

-- The opening window is checked only for new attempts. Existing attempts continue
-- to use the assessment engine's own timers and current enrollment checks.
create or replace function public.start_or_resume_worksheet(target_version uuid)
returns table (attempt_id uuid, started_at timestamptz, submitted_at timestamptz, worksheet_title text)
language plpgsql security definer set search_path='' as $$
#variable_conflict use_column
declare v public.worksheet_versions;
begin
 select x.* into v from public.worksheet_versions x
 cross join lateral public.student_course_worksheets(x.course_id) listing
 left join public.worksheet_dates d on d.version_id=x.id
 where x.id=target_version and listing.version_id=x.id
 and (listing.attempt_id is not null or assessment_private.worksheet_schedule_status(auth.uid(),x.course_id,d.kind,d.opens_at,d.due_at,statement_timestamp()) is null);
 if not found then raise insufficient_privilege; end if;
 insert into public.worksheet_attempts(student_id,worksheet_version_id,course_id)
 values(auth.uid(),v.id,v.course_id) on conflict(student_id,worksheet_version_id) do nothing;
 return query select a.id,a.started_at,a.submitted_at,v.title from public.worksheet_attempts a
 where a.student_id=auth.uid() and a.worksheet_version_id=v.id;
end $$;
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
 where p.published_at<=now() and (p.expires_at is null or p.expires_at>now())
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
