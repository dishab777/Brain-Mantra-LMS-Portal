import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { callbackErrorReason, type AuthErrorReason } from "@/lib/auth-errors";

export async function GET(request: Request) {
  const url = new URL(request.url); const code = url.searchParams.get("code");
  function redirectTo(path: string) {
    const response = NextResponse.redirect(new URL(path, url.origin));
    response.headers.set("Cache-Control", "no-store");
    response.headers.set("Referrer-Policy", "no-referrer");
    return response;
  }
  function fail(reason: AuthErrorReason) {
    console.warn("Authentication callback failed:", reason);
    return redirectTo(`/auth/error?reason=${reason}`);
  }
  if (!code) return fail(url.searchParams.has("error") ? callbackErrorReason(url.searchParams.get("error"), url.searchParams.get("error_code")) : "link");
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (error || !data.user) return fail(callbackErrorReason(null, error?.code ?? null));
    const { data: profile, error: profileError } = await supabase.from("profiles").select("role, is_active").eq("id", data.user.id).maybeSingle();
    if (profileError) return fail("service");
    if (!profile || !profile.is_active) return fail("account");
    if (profile.role !== "admin" && profile.role !== "teacher" && profile.role !== "student") return fail("account");
    if (profile.role === "student") {
      if ("redirectType" in data && data.redirectType === "recovery") {
        return redirectTo("/dashboard/student/account?reset=1");
      }
      if (data.user.identities?.some(identity => identity.provider === "google")) {
        const { data: login } = await supabase.rpc("my_student_login", { claim_welcome: true });
        if (login?.welcome) return redirectTo("/dashboard/student/account?welcome=1");
      }
    }
    return redirectTo(`/dashboard/${profile.role}`);
  } catch {
    return fail("service");
  }
}
