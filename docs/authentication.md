# Authentication setup

The app uses Supabase Auth with PKCE. A successful OAuth or email code is exchanged at `/auth/callback` and the user's active profile determines the dashboard. The `profiles` trigger defaults newly created users to the student role; signing in does not create an enrollment or grant teacher or administrator access. Identity linking is handled by Supabase, not by matching email addresses in application code.

## Google provider

1. In Google Cloud Console, configure the OAuth consent screen and create a **Web application** OAuth client.
2. Add the Supabase Auth callback as an authorized redirect URI: `https://embcanrecdwtuallqpmi.supabase.co/auth/v1/callback`.
3. In the Supabase project dashboard, open Authentication → Sign In / Providers → Google. Enable the provider and enter the Google client ID and secret directly there. Never put the client secret in frontend environment variables or commit it.
4. In Supabase Authentication → URL Configuration, keep `http://localhost:3000/auth/callback` as an allowed redirect for local development. Once the actual production domain is confirmed, add its exact `/auth/callback` URL as a separate allowed redirect; do not use an unrestricted wildcard.
5. Test the flow from the login page in the same browser. The Google button is enabled only when Supabase reports the provider is available.

## Existing email links

The login page no longer requests email sign-in links. The callback remains compatible with previously issued links until they expire. PKCE stores a verifier in the initiating browser, so opening a link in a different browser, clearing site data, or reusing an expired link can prevent the exchange. Do not share links or authorization codes. A missing or inactive application profile produces an account-help message; it does not grant access.

The exact production domain, provider credentials, SMTP configuration, real email delivery, identity linking, and complete OAuth/email-to-dashboard flow must be verified in their target environments before production launch.
