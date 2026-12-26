import { BookOpen, CircleCheck, RefreshCw } from "lucide-react";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/app-shell";

export const instant = false;

export default async function StudentDashboard() {
  const { user, profile } = await requireUser(["student"]);
  const supabase = await createClient();
  const { data: courses, error } = await supabase.from("courses").select("id, code, title, description, status").eq("status", "published").order("title");

  return <AppShell role="student" name={profile.full_name}><section className="min-w-0 space-y-7">
    <div className="flex flex-wrap items-center justify-between gap-5 rounded-2xl border border-orange-200 bg-orange-50/60 p-6 sm:p-8">
      <div className="flex items-center gap-4"><div className="grid size-14 shrink-0 place-items-center rounded-full bg-emerald-100 text-emerald-700"><BookOpen size={25} /></div><div><p className="mb-1 text-xs font-bold uppercase tracking-wider text-orange-700">Student learning space</p><h1 className="font-[family-name:var(--font-display)] text-3xl font-extrabold">Welcome, {profile.full_name || "Learner"}!</h1><p className="mt-2 text-sm text-slate-600">{user.email}</p></div></div>
      <Link href="/dashboard/student" className="inline-flex items-center gap-2 rounded-xl border border-orange-300 bg-white px-4 py-2.5 text-sm font-bold text-orange-700"><RefreshCw size={15} /> Check course access</Link>
    </div>
    <div><p className="text-xs font-extrabold uppercase tracking-[.14em] text-orange-600">Your learning</p><h2 className="mt-2 font-[family-name:var(--font-display)] text-3xl font-extrabold">Your enrolled courses</h2><p className="mt-2 text-sm leading-6 text-slate-600">Courses assigned to you appear here when they are available.</p></div>
    {error ? <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-6 text-red-800">We couldn’t load your courses. Please refresh and try again.</div> : !courses?.length ? <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center"><BookOpen className="mx-auto text-orange-500" size={32} /><h3 className="mt-4 text-lg font-extrabold">No courses assigned yet</h3><p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-600">Your courses will appear here after your administrator assigns them and makes them available.</p></div> : <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{courses.map((course) => <article key={course.id} className="flex flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"><div className="flex items-center justify-between gap-3"><span className="rounded-full bg-orange-50 px-3 py-1 text-xs font-bold text-orange-700">{course.code}</span><span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700"><CircleCheck size={13} /> Enrolled</span></div><h3 className="mt-5 text-lg font-extrabold">{course.title}</h3><p className="mt-2 flex-1 text-sm leading-6 text-slate-600">{course.description || "Your course is ready."}</p><Link href={`/dashboard/student/courses/${course.id}`} className="mt-5 rounded-xl bg-[#e85f24] px-4 py-3 text-center text-sm font-bold text-white hover:bg-orange-700">Open course</Link></article>)}</div>}
  </section></AppShell>;
}
