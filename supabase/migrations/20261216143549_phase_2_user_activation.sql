-- Phase 2 account lifecycle. Deactivation preserves academic history and never deletes a user.
alter table public.profiles
  add column is_active boolean not null default true;

create index profiles_role_active_idx on public.profiles(role, is_active);
