
import { AppShell } from "@/components/app-shell";
import { requireUser } from "@/lib/auth";

export const instant = false;

export default async function TeacherLayout({ children }: { children: React.ReactNode }) {
  const { profile } = await requireUser(["teacher"]);
  return <AppShell role="teacher" name={profile.full_name}>{children}</AppShell>;
}
