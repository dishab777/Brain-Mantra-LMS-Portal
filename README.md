# BrainMantra LMS

A new, independent LMS for BrainMantra Abacus Academy. It is a Next.js App Router application with Supabase Auth, PostgreSQL, Storage, and Row Level Security. It does not reuse the legacy application.

## Phase 1 included

- A responsive, distinct public and sign-in experience.
- Google sign-in through Supabase Auth, with separate browser and server clients.
- Protected dashboard route and role foundation: `admin`, `teacher`, and `student`.
- Supabase migration for profiles, academy settings, courses, teacher assignments, enrollments, minimal audit events, and RLS.
- Academy defaults: Asia/Kolkata, Monday coursework and homework rest day, and a 70% passing threshold. The settings page supports matching the rest day to the configured coursework day.

## Local setup

1. Copy `.env.example` to `.env.local` and fill in values from the appropriate Supabase project.
2. Use a separate development Supabase project. Review migration history and preview pending migrations before applying them; do not rerun the initial migration on an existing schema. The submission-foundation migration is still under development and must not be applied without completing its security and concurrency checks.
3. Configure Google and the local callback `http://localhost:3000/auth/callback` as described in [authentication setup](docs/authentication.md).
4. Create and promote the first administrator only after verifying the intended account, as described below.
5. Run `npm run dev`, then visit `http://localhost:3000`.

Run `npm run lint` and `npm run build` before deployment. For Vercel, configure the same environment variables per Development, Preview/Staging, and Production, each backed by the appropriate separate Supabase project. Never expose `SUPABASE_SERVICE_ROLE_KEY` with a `NEXT_PUBLIC_` prefix.

## Data migration boundary

The legacy system is not touched by this project. The 100 Day Challenge will be migrated in Phase 8 only from an approved, read-only export with immutable legacy identifiers, record-count verification, and a documented exception report.

## First administrator and production authentication

1. Configure a verified production `NEXT_PUBLIC_APP_URL` in Vercel before sending invitations.
2. In Supabase Auth URL Configuration, set the Site URL to that exact origin and allow only its `/auth/callback` URL plus `http://localhost:3000/auth/callback` for local development.
3. Use the sign-in page to create the intended account, verify its identity, then promote it once in the Supabase SQL Editor (replace the email locally; never commit it):

```sql
update public.profiles
set role = 'admin'
where id = (select id from auth.users where email = 'your-admin-email@example.com');
```

4. Add `SUPABASE_SERVICE_ROLE_KEY` only to Vercel and `.env.local`, never with a `NEXT_PUBLIC_` prefix. This enables server-side invitations.
