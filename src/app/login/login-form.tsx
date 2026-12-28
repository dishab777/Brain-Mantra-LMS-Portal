"use client";

import { StudentLogin } from "./password-forms";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { requestEmailSignIn } from "@/lib/email-sign-in";

export function LoginForm({ googleEnabled }: { googleEnabled: boolean }) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState("");
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailMessage, setEmailMessage] = useState("");

  async function signInWithGoogle() {
    setBusy(true); setMessage("");
    try {
      const { error } = await createClient().auth.signInWithOAuth({ provider: "google", options: { redirectTo: `${window.location.origin}/auth/callback` } });
      if (error) { setMessage("Google sign-in could not be started. Please try again or contact the academy."); setBusy(false); }
    } catch {
      setMessage("Google sign-in is unavailable right now. Please try again or contact the academy."); setBusy(false);
    }
  }

  async function sendEmailLink(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (emailBusy) return;
    setEmailBusy(true); setEmailMessage("");
    try {
      // The fallback is for existing accounts; never create a second identity here.
      await requestEmailSignIn(createClient(), email, window.location.origin);
      // The same message is shown for unknown accounts to avoid revealing membership.
      setEmailMessage("If this email can sign in, a link may arrive shortly. Check your inbox and spam folder, and open it in this browser.");
    } catch {
      setEmailMessage("The sign-in request could not be sent. Check your connection and try again.");
    } finally {
      setEmailBusy(false);
    }
  }

  return <div className="mt-8"><button type="button" onClick={signInWithGoogle} disabled={!googleEnabled || busy} className="flex w-full items-center justify-center gap-3 rounded-xl border border-slate-300 bg-white px-5 py-3.5 font-bold text-slate-800 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"><svg aria-hidden="true" viewBox="0 0 48 48" className="size-5"><path fill="#4285F4" d="M43.6 24.5c0-1.4-.1-2.7-.4-4H24v7.6h11c-.5 2.5-1.9 4.6-4 6v5h6.5c3.8-3.5 6.1-8.6 6.1-14.6z"/><path fill="#34A853" d="M24 44c5.4 0 9.9-1.8 13.2-4.9l-6.5-5c-1.8 1.2-4.1 1.9-6.7 1.9-5.2 0-9.6-3.5-11.2-8.2H6.1V33C9.4 39.5 16.2 44 24 44z"/><path fill="#FBBC05" d="M12.8 27.8a12.1 12.1 0 0 1 0-7.6V15H6.1a20 20 0 0 0 0 18z"/><path fill="#EA4335" d="M24 12c2.9 0 5.5 1 7.6 3l5.7-5.7A19.2 19.2 0 0 0 24 4C16.2 4 9.4 8.5 6.1 15l6.7 5.2C14.4 15.5 18.8 12 24 12z"/></svg>{busy ? "Connecting to Google…" : "Continue with Google"}</button>{!googleEnabled && <p className="mt-3 text-center text-sm text-slate-600">Google sign-in is being set up. Please contact the academy for help.</p>}{message && <p role="status" className="mt-5 rounded-xl bg-slate-100 p-3 text-sm text-slate-700">{message}</p>}<StudentLogin/><details className="mt-5"><summary className="cursor-pointer text-sm font-bold">Sign in with an email link</summary><form onSubmit={sendEmailLink} className="mt-8 border-t border-slate-200 pt-6"><h2 className="font-bold text-slate-800">Or sign in with an email link</h2><p className="mt-1 text-sm text-slate-600">For an existing account, we’ll email a sign-in link.</p><label htmlFor="login-email" className="mt-4 block text-sm font-semibold text-slate-700">Email address</label><input id="login-email" type="email" autoComplete="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-100" /><button type="submit" disabled={emailBusy} className="mt-3 w-full rounded-xl bg-orange-600 px-5 py-3 font-bold text-white hover:bg-orange-700 disabled:opacity-60">{emailBusy ? "Requesting link…" : "Email me a sign-in link"}</button>{emailMessage && <p role="status" className="mt-4 text-sm text-slate-600">{emailMessage}</p>}</form></details></div>;
}
