-- Reconciles the hosted schema created outside Supabase CLI migration history.
-- Weekdays use PostgreSQL extract(dow): Sunday=0, Monday=1, ... Saturday=6.
-- The rest day is a configurable override; its initial/default value follows CW day.
alter table public.academy_settings
  alter column hw_rest_day set default 1;

update public.academy_settings
set hw_rest_day = cw_day,
    updated_at = now()
where hw_rest_day = 6 and cw_day = 1;

-- Keep trigger helper's name resolution fixed, as required for security-definer-safe schemas.
alter function public.set_updated_at() set search_path = public;

-- Trigger-only function must not be callable through the Data API.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
