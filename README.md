# BrainMantra LMS

A new, independent LMS for BrainMantra Abacus Academy. It is a Next.js App Router application with Supabase Auth, PostgreSQL, Storage, and Row Level Security. It does not reuse the legacy application.

## Phase 1 included

- A responsive, distinct public and sign-in experience.
- Passwordless email authentication with separate browser and server Supabase clients.
- Protected dashboard route and role foundation: `admin`, `teacher`, and `student`.
- Supabase migration for profiles, academy settings, courses, teacher assignments, enrollments, minimal audit events, and RLS.
- Academy defaults: Asia/Kolkata, Monday coursework, Saturday homework rest day, and a 70% passing threshold.

## Local setup

1. Copy `.env.example` to `.env.local` and fill in values from the appropriate Supabase project.
2. In Supabase SQL Editor (development project first), run `supabase/migrations/202612160001_phase_1_foundation.sql`.
3. Set the required Site URL and redirect URL for local development: `http://localhost:3000/auth/callback`.
4. Invite the first administrator and promote their profile with the commented SQL at the bottom of the migration.
5. Run `npm run dev`, then visit `http://localhost:3000`.

Run `npm run lint` and `npm run build` before deployment. For Vercel, configure the same environment variables per Development, Preview/Staging, and Production, each backed by the appropriate separate Supabase project. Never expose `SUPABASE_SERVICE_ROLE_KEY` with a `NEXT_PUBLIC_` prefix.

## Data migration boundary

The legacy system is not touched by this project. The 100 Day Challenge will be migrated in Phase 8 only from an approved, read-only export with immutable legacy identifiers, record-count verification, and a documented exception report.

## First administrator and production authentication

1. Configure a verified production `NEXT_PUBLIC_APP_URL` in Vercel before sending invitations.
2. In Supabase Auth URL Configuration, set the Site URL to that exact origin and allow only its `/auth/callback` URL plus `http://localhost:3000/auth/callback` for local development.
3. Use the sign-in page to create the first passwordless account, then promote it once in the Supabase SQL Editor (replace the email locally; never commit it):

```sql
update public.profiles
set role = 'admin'
where id = (select id from auth.users where email = 'your-admin-email@example.com');
```

4. Add `SUPABASE_SERVICE_ROLE_KEY` only to Vercel and `.env.local`, never with a `NEXT_PUBLIC_` prefix. This enables server-side invitations.
