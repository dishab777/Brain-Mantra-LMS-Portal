import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type UserRole = "admin" | "student";

const getActiveAccount = cache(async () => {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile } = await supabase.from("profiles").select("id, full_name, role, is_active").eq("id", user.id).single();
  if (!profile || !["admin","student"].includes(profile.role)) redirect("/auth/error");
  if (!profile.is_active) redirect("/auth/error?reason=inactive");
  return { user, profile: profile as { id: string; full_name: string; role: UserRole; is_active: boolean } };
});

export async function requireUser(roles?: UserRole[]) {
  const account = await getActiveAccount();
  if (roles && !roles.includes(account.profile.role)) redirect("/dashboard");
  return account;
}
