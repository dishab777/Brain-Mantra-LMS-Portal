# Authentication setup

The app uses Supabase Auth with PKCE. A successful OAuth or email code is exchanged at `/auth/callback` and the user's active profile determines the dashboard. The `profiles` trigger defaults newly created users to the student role; signing in does not create an enrollment or grant teacher or administrator access. Identity linking is handled by Supabase, not by matching email addresses in application code.

## Google provider

1. In Google Cloud Console, configure the OAuth consent screen and create a **Web application** OAuth client.
2. Add the Supabase Auth callback as an authorized redirect URI: `https://embcanrecdwtuallqpmi.supabase.co/auth/v1/callback`.
3. In the Supabase project dashboard, open Authentication → Sign In / Providers → Google. Enable the provider and enter the Google client ID and secret directly there. Never put the client secret in frontend environment variables or commit it.
4. In Supabase Authentication → URL Configuration, keep `http://localhost:3000/auth/callback` for local development and `https://brain-mantra-lms-portal.vercel.app/auth/callback` for the current hosted application. Add exact callback URLs for any additional verified domains; do not use an unrestricted wildcard.
5. Test the flow from the login page in the same browser. The Google button is enabled only when Supabase reports the provider is available.

## Student passwords

Each student profile has a permanent, database-generated handle. The login server action needs the server-only Supabase service key for rate limiting and identity lookup. It checks the Supabase password session's user ID and active student handle before setting application cookies. Never put this key in a public variable.

The first Google callback for a student without password setup opens My account. Students can dismiss the prompt and return there later. A verified login within the last 15 minutes authorizes setup or a change. Supabase manages passwords. A separate flag records explicit setup because an Auth user may have an automatically generated password hash.

Forgot password uses the existing callback and requires the same browser for PKCE. The reset form opens on My account. No password or reset token is included in the account page URL. App limits per ten minutes are 8 attempts per handle, 40 login/reset requests per network, 3 reset requests per email, and 8 changes per user. Supabase applies its own limits independently.

## Email sign-in fallback

The login page can request a sign-in link for an existing Supabase account. It does not create an account from an unrecognized email. The response deliberately does not disclose whether the account exists. Email delivery depends on the Supabase email configuration; a request confirmation does not prove that a message was sent or delivered. PKCE stores a verifier in the initiating browser, so opening a link in a different browser, clearing site data, or reusing an expired link can prevent the exchange. Do not share links or authorization codes. A missing or inactive application profile produces an account-help message; it does not grant access.

The Google provider's credentials, identity linking, and complete OAuth-to-dashboard flow must be verified in each target environment before production launch.
