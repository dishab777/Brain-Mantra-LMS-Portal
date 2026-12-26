-- Student-editable contact information is separate from authorization and academic records.
create table public.student_profiles (
  student_id uuid primary key references public.profiles(id) on delete restrict,
  student_name text not null check (char_length(student_name) between 1 and 120),
  guardian_name text not null default '' check (char_length(guardian_name) <= 120),
  phone text not null default '' check (char_length(phone) <= 30),
  age_grade text not null default '' check (char_length(age_grade) <= 80),
  country text not null default '' check (char_length(country) <= 100),
  region text not null default '' check (char_length(region) <= 100),
  city text not null default '' check (char_length(city) <= 100),
  updated_at timestamptz not null default now()
);
alter table public.student_profiles enable row level security;
grant select, insert, update on public.student_profiles to authenticated;
create policy "active students read their profile" on public.student_profiles for select to authenticated
  using (student_id = (select auth.uid()) and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'student' and p.is_active));
create policy "active students create their profile" on public.student_profiles for insert to authenticated
  with check (student_id = (select auth.uid()) and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'student' and p.is_active));
create policy "active students update their profile" on public.student_profiles for update to authenticated
  using (student_id = (select auth.uid()) and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'student' and p.is_active))
  with check (student_id = (select auth.uid()) and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'student' and p.is_active));
create trigger student_profiles_updated_at before update on public.student_profiles for each row execute function public.set_updated_at();
