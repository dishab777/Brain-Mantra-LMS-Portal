import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type UserRole = "admin" | "teacher" | "student";

export async function requireUser(roles?: UserRole[]) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile } = await supabase.from("profiles").select("id, full_name, role").eq("id", user.id).single();
  if (!profile || (roles && !roles.includes(profile.role as UserRole))) redirect("/dashboard");
  return { user, profile: profile as { id: string; full_name: string; role: UserRole } };
}
