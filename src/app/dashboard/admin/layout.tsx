import { requireUser } from "@/lib/auth";
import { AppShell } from "@/components/app-shell";

export const instant = false;

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { profile } = await requireUser(["admin"]);
  return <AppShell role="admin" name={profile.full_name}>{children}</AppShell>;
}
