-- BrainMantra LMS Phase 1: identity, academy settings, course foundation, and RLS.
-- Auth credentials stay in auth.users. This schema stores only academic identity and access data.
create type public.app_role as enum ('admin', 'teacher', 'student');
create type public.course_status as enum ('draft', 'published', 'archived');

create table public.academy_settings (
  id boolean primary key default true check (id),
  academy_name text not null default 'BrainMantra Abacus Academy',
  timezone text not null default 'Asia/Kolkata',
  default_passing_percentage numeric(5,2) not null default 70 check (default_passing_percentage between 0 and 100),
  cw_day smallint not null default 1 check (cw_day between 0 and 6),
  hw_rest_day smallint not null default 6 check (hw_rest_day between 0 and 6),
  updated_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  role public.app_role not null default 'student',
  avatar_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.courses (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  title text not null,
  description text,
  status public.course_status not null default 'draft',
  passing_percentage numeric(5,2) check (passing_percentage between 0 and 100),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.course_teachers (
  course_id uuid not null references public.courses(id) on delete cascade,
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  assigned_at timestamptz not null default now(),
  primary key (course_id, teacher_id)
);

create table public.enrollments (
  course_id uuid not null references public.courses(id) on delete restrict,
  student_id uuid not null references public.profiles(id) on delete restrict,
  enrolled_at timestamptz not null default now(),
  completed_at timestamptz,
  primary key (course_id, student_id)
);

create table public.audit_events (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  created_at timestamptz not null default now()
);

create index enrollments_student_id_idx on public.enrollments(student_id);
create index course_teachers_teacher_id_idx on public.course_teachers(teacher_id);
create index audit_events_actor_created_idx on public.audit_events(actor_id, created_at desc);

create function public.set_updated_at() returns trigger language plpgsql as $$ begin new.updated_at = now(); return new; end; $$;
create trigger profiles_updated_at before update on public.profiles for each row execute function public.set_updated_at();
create trigger courses_updated_at before update on public.courses for each row execute function public.set_updated_at();
create trigger academy_settings_updated_at before update on public.academy_settings for each row execute function public.set_updated_at();

create function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin insert into public.profiles (id, full_name) values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', '')); return new; end; $$;
create trigger on_auth_user_created after insert on auth.users for each row execute procedure public.handle_new_user();

create function public.current_role() returns public.app_role language sql stable security definer set search_path = public as $$ select role from public.profiles where id = auth.uid() $$;
create function public.is_course_teacher(target_course uuid) returns boolean language sql stable security definer set search_path = public as $$ select exists (select 1 from public.course_teachers where course_id = target_course and teacher_id = auth.uid()) $$;
create function public.is_enrolled(target_course uuid) returns boolean language sql stable security definer set search_path = public as $$ select exists (select 1 from public.enrollments where course_id = target_course and student_id = auth.uid()) $$;

alter table public.academy_settings enable row level security;
alter table public.profiles enable row level security;
alter table public.courses enable row level security;
alter table public.course_teachers enable row level security;
alter table public.enrollments enable row level security;
alter table public.audit_events enable row level security;

create policy "authenticated users can read settings" on public.academy_settings for select to authenticated using (true);
create policy "admins manage settings" on public.academy_settings for all to authenticated using (public.current_role() = 'admin') with check (public.current_role() = 'admin');
create policy "users read own profile" on public.profiles for select to authenticated using (id = auth.uid() or public.current_role() = 'admin');
-- Profile updates are intentionally admin-only in Phase 1. A later narrowly scoped RPC will
-- permit safe self-service fields without allowing a user to promote their own role.
create policy "admins manage profiles" on public.profiles for update to authenticated using (public.current_role() = 'admin') with check (public.current_role() = 'admin');
create policy "course members can read courses" on public.courses for select to authenticated using (public.current_role() = 'admin' or public.is_course_teacher(id) or public.is_enrolled(id));
create policy "admins manage courses" on public.courses for all to authenticated using (public.current_role() = 'admin') with check (public.current_role() = 'admin');
create policy "admins and assigned teachers read assignments" on public.course_teachers for select to authenticated using (public.current_role() = 'admin' or teacher_id = auth.uid());
create policy "admins manage teacher assignments" on public.course_teachers for all to authenticated using (public.current_role() = 'admin') with check (public.current_role() = 'admin');
create policy "members see course enrollments" on public.enrollments for select to authenticated using (student_id = auth.uid() or public.current_role() = 'admin' or public.is_course_teacher(course_id));
create policy "admins manage enrollments" on public.enrollments for all to authenticated using (public.current_role() = 'admin') with check (public.current_role() = 'admin');
create policy "admins read audit events" on public.audit_events for select to authenticated using (public.current_role() = 'admin');

insert into public.academy_settings (id) values (true) on conflict (id) do nothing;
-- The initial admin is deliberately not hard-coded. After inviting a user, set the role once in Supabase SQL:
-- update public.profiles set role = 'admin' where id = '<auth-user-uuid>';
