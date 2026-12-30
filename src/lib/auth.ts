import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export const roles = ["admin", "teacher", "student"] as const;
export type UserRole = typeof roles[number];

export const roleHome: Record<UserRole, string> = {
  admin: "/admin", teacher: "/account-status", student: "/dashboard/student",
};

export function isUserRole(value: unknown): value is UserRole {
  return roles.some(role => role === value);
}

const getActiveAccount = cache(async () => {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile } = await supabase.from("profiles").select("id, full_name, role, is_active").eq("id", user.id).single();
  if (!profile || !isUserRole(profile.role)) redirect("/auth/error");
  if (!profile.is_active) redirect("/auth/error?reason=inactive");
  return { user, profile: profile as { id: string; full_name: string; role: UserRole; is_active: boolean } };
});

export async function requireUser(roles?: UserRole[]) {
  const account = await getActiveAccount();
  if (roles && !roles.includes(account.profile.role)) redirect("/dashboard");
  return account;
}
