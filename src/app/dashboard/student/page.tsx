import { requireUser } from "@/lib/auth";
import { AppShell } from "@/components/app-shell";
export const instant = false;
export default async function StudentDashboard() { const { profile } = await requireUser(["student"]); return <AppShell role="student" name={profile.full_name}><section className="rounded-2xl border bg-white p-8"><p className="font-bold uppercase tracking-wider text-orange-600">Learning space</p><h1 className="mt-2 text-3xl font-extrabold">Welcome, {profile.full_name || "Learner"}</h1><p className="mt-3 text-slate-600">Your lessons, practice, results, feedback, and achievements will appear here as the student experience is completed.</p></section></AppShell>; }
