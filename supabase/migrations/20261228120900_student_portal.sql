-- Attendance is recorded per student and actual class, never inferred from a weekday.
create table public.attendance (
 id uuid primary key default gen_random_uuid(),
 course_id uuid not null references public.courses,
 student_id uuid not null references public.profiles,
 starts_at timestamptz not null,
 class_label text check(length(class_label)<=180),
 status text not null check(status in ('present','absent','holiday','cancelled','scheduled','excused')),
 created_at timestamptz not null default now(),
 unique(course_id,student_id,starts_at)
);
create index attendance_history on public.attendance(student_id,starts_at desc);
create table public.student_schedule (
 student_id uuid primary key references public.profiles on delete cascade,
 cw_day smallint check(cw_day between 0 and 6),
 hw_rest_day smallint check(hw_rest_day between 0 and 6),
 class_start time, class_end time,
 check((class_start is null)=(class_end is null) and class_start<class_end)
);
create table public.worksheet_dates (
 version_id uuid primary key references public.worksheet_versions,
 kind text not null check(kind in ('CW','HW','Assignment')),
 opens_at timestamptz, due_at timestamptz, check(due_at>opens_at),
 updated_at timestamptz not null default now()
);
create trigger dates_updated before update on public.worksheet_dates for each row execute function public.set_updated_at();
create table public.announcements (
 id uuid primary key default gen_random_uuid(),
 course_id uuid references public.courses,
 author_id uuid not null default auth.uid() references public.profiles,
 title text not null check(length(trim(title)) between 1 and 180),
 message text not null check(length(trim(message)) between 1 and 12000),
 link text check(link ~ '^https://[^[:space:]]+$'),
 pinned boolean not null default false,
 published_at timestamptz, expires_at timestamptz,
 created_at timestamptz not null default now(),
 check(expires_at>published_at)
);
create index announcement_feed on public.announcements(course_id,published_at desc);
create table public.notification_reads (
 student_id uuid references public.profiles on delete cascade,
 event_key text, read_at timestamptz not null default now(),
 primary key(student_id,event_key)
);
create table public.schedule_changes (
 id uuid primary key default gen_random_uuid(),
 student_id uuid references public.profiles on delete cascade,
 changed_at timestamptz not null default now()
);
create index schedule_history on public.schedule_changes(student_id,changed_at desc);
alter table public.attendance enable row level security;
alter table public.announcements enable row level security;
alter table public.student_schedule enable row level security;
alter table public.worksheet_dates enable row level security;
alter table public.notification_reads enable row level security;
alter table public.schedule_changes enable row level security;
revoke all on public.attendance,public.announcements,public.student_schedule,public.worksheet_dates,
 public.notification_reads,public.schedule_changes from public,anon,authenticated;
grant select,insert,update on public.attendance,public.announcements,public.student_schedule,public.worksheet_dates to authenticated;
create policy attendance_owner on public.attendance for select to authenticated using
 (student_id=auth.uid() and public.is_enrolled(course_id) and exists(select from public.courses where id=course_id and status='published'));
create policy attendance_staff on public.attendance for all to authenticated using
 (public.current_role()='admin' or public.is_course_teacher(course_id))
 with check ((public.current_role()='admin' or public.is_course_teacher(course_id))
 and exists(select from public.enrollments e where e.student_id=attendance.student_id and e.course_id=attendance.course_id));
create policy schedule_admin on public.student_schedule for all to authenticated using(public.current_role()='admin');
create policy schedule_self on public.student_schedule for select to authenticated using(student_id=auth.uid() and public.current_role()='student');
create policy dates_staff on public.worksheet_dates for all to authenticated using(public.current_role()='admin'
 or exists(select from public.worksheet_versions v where v.id=version_id and public.is_course_teacher(v.course_id)));
create policy announcements_staff on public.announcements for all to authenticated using
 (public.current_role()='admin' or (author_id=auth.uid() and public.is_course_teacher(course_id)))
 with check (author_id=auth.uid() and (public.current_role()='admin' or public.is_course_teacher(course_id)));
create policy announcements_students on public.announcements for select to authenticated using
 (public.current_role()='student' and published_at<=now() and (expires_at is null or expires_at>now())
 and (course_id is null or (public.is_enrolled(course_id) and exists(select from public.courses where id=course_id and status='published'))));

create function assessment_private.note_schedule() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='academy_settings' then
  if (new.cw_day,new.hw_rest_day,new.timezone) is distinct from (old.cw_day,old.hw_rest_day,old.timezone)
  then insert into public.schedule_changes default values; end if;
 elsif tg_op='INSERT' or new is distinct from old then
  insert into public.schedule_changes(student_id) values(new.student_id);
 end if;
 return new;
end $$;
create trigger academy_changed after update on public.academy_settings for each row execute function assessment_private.note_schedule();
create trigger hours_changed after insert or update on public.student_schedule for each row execute function assessment_private.note_schedule();

create or replace function public.student_course_worksheets(target_course uuid)
returns table (version_id uuid, title text, attempt_id uuid, started_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select v.id, v.title, a.id, a.started_at
  from public.worksheet_versions v
  join public.worksheets w on w.id = v.worksheet_id and w.course_id = v.course_id
  join public.courses c on c.id = w.course_id
  join public.enrollments e on e.course_id = c.id and e.student_id = auth.uid()
  join public.profiles p on p.id = auth.uid() and p.role = 'student' and p.is_active
  left join public.worksheet_attempts a on a.worksheet_version_id = v.id and a.student_id = p.id
  where c.id = target_course and c.status = 'published' and w.status = 'published'
    and v.published_at<=now()
    and (w.module_id is null or exists (select 1 from public.modules m where m.id = w.module_id and m.course_id = c.id and m.status = 'published'))
    and (a.id is not null or v.version = (select max(v2.version) from public.worksheet_versions v2 where v2.worksheet_id = w.id and v2.published_at<=now()))
  order by v.title, v.id;
$$;
revoke all on function public.student_course_worksheets(uuid) from public, anon;
grant execute on function public.student_course_worksheets(uuid) to authenticated;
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
 and (listing.attempt_id is not null or d.opens_at is null or d.opens_at<=now());
 if not found then raise insufficient_privilege; end if;
 insert into public.worksheet_attempts(student_id,worksheet_version_id,course_id)
 values(auth.uid(),v.id,v.course_id) on conflict(student_id,worksheet_version_id) do nothing;
 return query select a.id,a.started_at,a.submitted_at,v.title from public.worksheet_attempts a
 where a.student_id=auth.uid() and a.worksheet_version_id=v.id;
end $$;
revoke all on function public.start_or_resume_worksheet(uuid) from public,anon;
grant execute on function public.start_or_resume_worksheet(uuid) to authenticated;

-- Derive events from durable source rows. Visibility is rechecked even after an event was read.
create function public.student_portal() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid();
begin
 if public.current_role() is distinct from 'student' then raise insufficient_privilege; end if;
 return (
 with work as materialized (
 select c.id course,c.title course_name,v.id,v.title,case when d.opens_at is null or d.opens_at<=now() then v.instructions end instructions,v.published_at,d.kind,d.opens_at,d.due_at,d.updated_at,
 a.started_at,a.submitted_at,a.pass_threshold,marks.items,marks.evaluated
 from public.enrollments e join public.courses c on c.id=e.course_id
 cross join lateral public.student_course_worksheets(c.id) listing
 join public.worksheet_versions v on v.id=listing.version_id
 left join public.worksheet_dates d on d.version_id=v.id
 left join public.worksheet_attempts a on a.id=listing.attempt_id and a.student_id=uid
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
 ('result',case when evaluated is null then 'Result available' else 'Teacher evaluation complete' end,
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
 'schedule',(select jsonb_build_object('cw',coalesce(s.cw_day,k.cw_day),
 'rest',coalesce(s.hw_rest_day,case when k.hw_rest_day=k.cw_day then s.cw_day end,k.hw_rest_day),
 'start',s.class_start,'end',s.class_end,'zone',k.timezone)
 from public.academy_settings k left join public.student_schedule s on s.student_id=uid))
 );
end $$;
create function public.read_student_events(target text) returns text language plpgsql security definer set search_path='' as $$
declare dest text;
begin
 with visible as (select value->>'key' k,value->>'path' path from jsonb_array_elements(public.student_portal()->'events')
 where target='all' or value->>'key'=target),
 written as (insert into public.notification_reads(student_id,event_key) select auth.uid(),k from visible on conflict do nothing)
 select min(path) into dest from visible;
 return case when target='all' then '/notifications' else dest end;
end $$;
revoke all on function public.student_portal(),public.read_student_events(text) from public,anon;
grant execute on function public.student_portal(),public.read_student_events(text) to authenticated;
