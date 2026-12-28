create table public.lesson_completions (
 student_id uuid not null default auth.uid() references public.profiles,
 lesson_id uuid not null references public.lessons,
 completed_at timestamptz not null default now(),
 primary key(student_id,lesson_id)
);
alter table public.lesson_completions enable row level security;
revoke all on public.lesson_completions from public,anon,authenticated;
grant select,insert(lesson_id) on public.lesson_completions to authenticated;
create policy own_completion on public.lesson_completions for select to authenticated using (
 student_id=auth.uid() and public.current_role()='student' and exists(select from public.lessons l where l.id=lesson_id)
);
create policy complete_visible on public.lesson_completions for insert to authenticated with check (
 student_id=auth.uid() and public.current_role()='student' and exists(select from public.lessons l where l.id=lesson_id)
);

-- Private, course-prefixed paths. No public URLs or anonymous access.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('lesson-files','lesson-files',false,52428800,array['application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','text/csv','image/jpeg','image/png']);
create policy lesson_download on storage.objects for select to authenticated using (
 bucket_id='lesson-files' and exists (
 select from public.resources r join public.lessons l on l.id=r.lesson_id and l.course_id=r.course_id
 where r.storage_path=objects.name and split_part(objects.name,'/',1)=r.course_id::text
 ));
create policy lesson_upload on storage.objects for insert to authenticated with check (
 bucket_id='lesson-files' and exists(select from public.courses c where c.id::text=split_part(objects.name,'/',1)
 and (public.current_role()='admin' or public.is_course_teacher(c.id))));
