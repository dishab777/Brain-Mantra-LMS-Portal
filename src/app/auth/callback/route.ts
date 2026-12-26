import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const url = new URL(request.url); const code = url.searchParams.get("code");
  if (!code) return NextResponse.redirect(new URL("/auth/error", url.origin));
  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user) return NextResponse.redirect(new URL("/auth/error", url.origin));
  const { data: profile } = await supabase.from("profiles").select("role, is_active").eq("id", data.user.id).single();
  if (!profile || !profile.is_active) return NextResponse.redirect(new URL("/auth/error", url.origin));
  const destination = profile?.role === "admin" ? "/dashboard/admin" : profile?.role === "teacher" ? "/dashboard/teacher" : "/dashboard/student";
  return NextResponse.redirect(new URL(destination, url.origin));
}
