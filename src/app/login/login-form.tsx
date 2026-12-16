"use client";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export function LoginForm() {
  const [email, setEmail] = useState(""); const [message, setMessage] = useState(""); const [busy, setBusy] = useState(false);
  async function submit(event: React.FormEvent<HTMLFormElement>) { event.preventDefault(); setBusy(true); setMessage(""); try { const { error } = await createClient().auth.signInWithOtp({ email, options: { emailRedirectTo: `${window.location.origin}/auth/callback?next=/dashboard` } }); setMessage(error ? error.message : "Check your email for your secure sign-in link."); } catch { setMessage("Supabase is not configured yet. Add the environment values to continue."); } finally { setBusy(false); } }
  return <form onSubmit={submit} className="mt-8 space-y-5"><label className="block text-sm font-bold text-slate-700" htmlFor="email">Email address<input id="email" required type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3.5 font-normal outline-none transition focus:border-[#ff714b] focus:ring-4 focus:ring-orange-100" /></label><button disabled={busy} className="w-full rounded-xl bg-[#ff714b] px-5 py-3.5 font-bold text-white transition hover:bg-[#e85f3c] disabled:opacity-60">{busy ? "Sending secure link…" : "Send secure sign-in link"}</button>{message && <p role="status" className="rounded-xl bg-slate-100 p-3 text-sm text-slate-700">{message}</p>}</form>;
}
