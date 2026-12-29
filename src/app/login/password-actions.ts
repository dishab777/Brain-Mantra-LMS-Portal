"use server";
import { isUserRole } from "@/lib/auth";

import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient as createVerifier } from "@supabase/supabase-js";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { handle, password, setup } from "@/lib/student-password";

const denied = "Sign-in failed. Check your username and password, or try again later.";
const unavailable = "This service is temporarily unavailable. Please use Google or try again later.";

async function allow(scope: string, key: string) {
  const { data, error } = await createAdminClient().rpc("student_login_limit", {
    scope, subject: createHash("sha256").update(key).digest("hex"),
  });
  if (error) throw new Error("Rate limit unavailable");
  return data === true;
}

async function network() {
  const h = await headers();
  return allow("network", h.get("x-vercel-forwarded-for") || h.get("x-real-ip") || "local");
}

export async function loginStudent(_: string, form: FormData) {
  const identifier=String(form.get("username")??"").trim().toLowerCase();
  const email=z.email().safeParse(identifier);
  const name = handle.safeParse(identifier);
  const secret = password.safeParse(form.get("password"));
  if ((!name.success && !email.success) || !secret.success) return denied;
  try {
    if (!await network() || !await allow("login", identifier)) return denied;
    const { data: account, error } = email.success ? {data:null,error:null} : await createAdminClient()
      .rpc("resolve_student_login", { handle: name.data }).maybeSingle<{ student: string; email: string }>();
    if (error) return unavailable;
    // Keep the candidate session out of cookies until both ID and active role match.
    const verifier = createVerifier(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
    const { data } = await verifier.auth.signInWithPassword({
      email: email.data ?? account?.email ?? "unavailable@example.invalid", password: secret.data,
    });
    if (!data.session || !data.user || (!email.success && data.user.id!==account?.student)) return denied;
    const {data: profile}=await verifier.from("profiles").select("role,is_active").eq("id",data.user.id).single();
    if(!profile?.is_active || !isUserRole(profile.role)) return denied;
    if(profile.role==="student"){
    const { data: own } = await verifier.rpc("my_student_login");
    if (!own?.ready || (!email.success && own.username !== name.data)) return denied;
    }
    const client = await createClient();
    const { error: sessionError } = await client.auth.setSession(data.session);
    if (sessionError) return unavailable;
  } catch { return unavailable; }
  redirect("/dashboard");
}

export async function requestReset(_: string, form: FormData) {
  const email = z.email().max(254).safeParse(form.get("email"));
  if (!email.success) return "Enter a valid email address.";
  const sent = "If eligible, open the reset link in this browser. You can also sign in with Google and visit My account.";
  try {
    if (!await network() || !await allow("reset", email.data.toLowerCase())) return sent;
    const client = await createClient();
    const origin = (await headers()).get("origin");
    if (!origin || !["http://localhost:3000", "https://brain-mantra-lms-portal.vercel.app"].includes(origin)) return unavailable;
    const { error } = await client.auth.resetPasswordForEmail(email.data, { redirectTo: origin + "/auth/callback" });
    if (error && (error.status ?? 0) >= 500) return unavailable;
    return sent;
  } catch { return unavailable; }
}

export async function savePassword(_: string, form: FormData) {
  const input = setup.safeParse({ password: form.get("password"), confirmation: form.get("confirmation") });
  if (!input.success) return "Passwords must match and meet the requirements.";
  try {
    const client = await createClient();
    const { data: { user } } = await client.auth.getUser();
    const { data: own } = await client.rpc("my_student_login");
    if (!user || !own) return "Sign in again with an active student account.";
    const { data } = await client.auth.getClaims();
    const fresh = data?.claims.amr?.some(item => typeof item !== "string" &&
      ["oauth","otp","recovery","password"].includes(item.method) && item.timestamp > Date.now()/1000 - 900);
    if (!fresh) return "For security, sign out and sign in again before setting a password.";
    if (!await allow("change", user.id)) return "Too many attempts. Wait ten minutes and try again.";
    const { error } = await client.auth.updateUser({ password: input.data.password });
    if (error) return "Password rejected. Try a different password or request a fresh reset link.";
    const { data: enabled } = await createAdminClient().rpc("enable_student_password", { target: user.id });
    const { error: revoke } = await client.auth.signOut({ scope: "others" });
    if (!enabled) return "Password saved, but username access could not be confirmed. Sign in with Google and set a new password.";
    if (revoke) return "Password saved. Other sessions could not be signed out. Please sign out.";
  } catch { return unavailable; }
  redirect("/dashboard/student/account?changed=1");
}
