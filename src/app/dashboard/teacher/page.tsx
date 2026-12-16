import { requireUser } from "@/lib/auth";
import { AppShell } from "@/components/app-shell";
export const instant = false;
export default async function TeacherDashboard() { const { profile } = await requireUser(["teacher"]); return <AppShell role="teacher" name={profile.full_name}><section className="rounded-2xl border bg-white p-8"><p className="font-bold uppercase tracking-wider text-orange-600">Teacher workspace</p><h1 className="mt-2 text-3xl font-extrabold">Welcome, {profile.full_name || "Teacher"}</h1><p className="mt-3 text-slate-600">Your assigned courses, content tools, and grading queue will appear here as the teaching phase is completed.</p></section></AppShell>; }
