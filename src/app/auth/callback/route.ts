import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";

export async function GET(request: Request) {
  const url = new URL(request.url); const code = url.searchParams.get("code");
  if (!code) return NextResponse.redirect(new URL("/auth/error", url.origin));
  const response = NextResponse.redirect(new URL("/dashboard", url.origin));
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { cookies: { getAll: () => [], setAll: (items) => items.forEach(({ name, value, options }) => response.cookies.set(name, value, options)) } });
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user) return NextResponse.redirect(new URL("/auth/error", url.origin));
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", data.user.id).single();
  const destination = profile?.role === "admin" ? "/dashboard/admin" : profile?.role === "teacher" ? "/dashboard/teacher" : "/dashboard/student";
  return NextResponse.redirect(new URL(destination, url.origin));
}
