"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export function LoginForm({ googleEnabled }: { googleEnabled: boolean }) {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState<"email" | "google" | null>(null);

  async function signInWithGoogle() {
    setBusy("google"); setMessage("");
    try {
      const { error } = await createClient().auth.signInWithOAuth({ provider: "google", options: { redirectTo: `${window.location.origin}/auth/callback` } });
      if (error) { setMessage("Google sign-in could not be started. Please try again or use email."); setBusy(null); }
    } catch {
      setMessage("Google sign-in is unavailable right now. Please try again or use email."); setBusy(null);
    }
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy("email"); setMessage("");
    try {
      const { error } = await createClient().auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: `${window.location.origin}/auth/callback` } });
      setMessage(error ? "We couldn’t send a sign-in link. Please check the email address and try again." : "Check your email for your secure sign-in link. Open it in the same browser and device where you requested it.");
    } catch {
      setMessage("Unable to send a sign-in link right now. Please try again.");
    } finally { setBusy(null); }
  }

  return <div className="mt-8"><button type="button" onClick={signInWithGoogle} disabled={!googleEnabled || busy !== null} className="flex w-full items-center justify-center gap-3 rounded-xl border border-slate-300 bg-white px-5 py-3.5 font-bold text-slate-800 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"><span aria-hidden="true" className="text-xl font-extrabold text-blue-600">G</span>{busy === "google" ? "Connecting to Google…" : "Continue with Google"}</button>{!googleEnabled && <p className="mt-2 text-center text-xs text-slate-500">Google sign-in is not available right now. Please use email.</p>}<div className="my-7 flex items-center gap-3 text-xs font-bold uppercase tracking-wider text-slate-400"><span className="h-px flex-1 bg-slate-200" />or continue with email<span className="h-px flex-1 bg-slate-200" /></div><form onSubmit={submit} className="space-y-5"><label className="block text-sm font-bold text-slate-700" htmlFor="email">Email address<input id="email" required type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3.5 font-normal outline-none transition focus:border-[#ff714b] focus:ring-4 focus:ring-orange-100" /></label><button disabled={busy !== null} className="w-full rounded-xl bg-[#ff714b] px-5 py-3.5 font-bold text-white transition hover:bg-[#e85f3c] disabled:opacity-60">{busy === "email" ? "Sending secure link…" : "Send secure sign-in link"}</button></form>{message && <p role="status" className="mt-5 rounded-xl bg-slate-100 p-3 text-sm text-slate-700">{message}</p>}</div>;
}
