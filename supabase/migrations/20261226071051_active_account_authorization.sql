-- Existing assignments stay intact. Authorization stops immediately when a profile is inactive.
create or replace function public.current_role() returns public.app_role
language sql stable security definer set search_path = public
as $$ select p.role from public.profiles p where p.id = (select auth.uid()) and p.is_active $$;

create or replace function public.is_course_teacher(target_course uuid) returns boolean
language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.course_teachers ct join public.profiles p on p.id = ct.teacher_id where ct.course_id = target_course and p.id = (select auth.uid()) and p.is_active and p.role = 'teacher') $$;

create or replace function public.is_enrolled(target_course uuid) returns boolean
language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.enrollments e join public.profiles p on p.id = e.student_id where e.course_id = target_course and p.id = (select auth.uid()) and p.is_active and p.role = 'student') $$;

revoke execute on function public.current_role() from public, anon;
revoke execute on function public.is_course_teacher(uuid) from public, anon;
revoke execute on function public.is_enrolled(uuid) from public, anon;
grant execute on function public.current_role(), public.is_course_teacher(uuid), public.is_enrolled(uuid) to authenticated;

-- Restrictive policies combine with existing permissions, including direct-ID policies.
create policy "active accounts only" on public.profiles as restrictive for all to authenticated using ((select public.current_role()) is not null) with check ((select public.current_role()) is not null);
-- Administrative profile updates must target another account. Self-service contact
-- edits use student_profiles instead and never include authorization fields.
create policy "administrators cannot update their own profile" on public.profiles as restrictive for update to authenticated using (id <> (select auth.uid())) with check (id <> (select auth.uid()));
create policy "active accounts only" on public.academy_settings as restrictive for all to authenticated using ((select public.current_role()) is not null) with check ((select public.current_role()) is not null);
create policy "active accounts only" on public.courses as restrictive for all to authenticated using ((select public.current_role()) is not null) with check ((select public.current_role()) is not null);
create policy "active accounts only" on public.course_teachers as restrictive for all to authenticated using ((select public.current_role()) is not null) with check ((select public.current_role()) is not null);
create policy "active accounts only" on public.enrollments as restrictive for all to authenticated using ((select public.current_role()) is not null) with check ((select public.current_role()) is not null);
create policy "active accounts only" on public.audit_events as restrictive for all to authenticated using ((select public.current_role()) is not null) with check ((select public.current_role()) is not null);

alter policy "course members can read courses" on public.courses to authenticated
using (public.current_role() = 'admin' or public.is_course_teacher(id) or (status = 'published' and public.is_enrolled(id)));
