import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { AppShell } from "@/components/app-shell";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const instant = false;

export default async function StudentCoursePage({ params }: { params: Promise<{ courseId: string }> }) {
  const { user, profile } = await requireUser(["student"]);
  const parsed = z.uuid().safeParse((await params).courseId);
  if (!parsed.success) notFound();

  const supabase = await createClient();
  // Recheck enrollment at request time in addition to relying on course RLS.
  const { data: enrollment, error: enrollmentError } = await supabase.from("enrollments").select("course_id").eq("course_id", parsed.data).eq("student_id", user.id).maybeSingle();
  if (enrollmentError) throw new Error("Unable to check course access");
  if (!enrollment) notFound();
  const { data: course, error } = await supabase.from("courses").select("title, code, description").eq("id", parsed.data).eq("status", "published").maybeSingle();
  if (error) throw new Error("Unable to load course");
  if (!course) notFound();

  return <AppShell role="student" name={profile.full_name}><section className="space-y-6"><Link href="/dashboard/student" className="inline-block text-sm font-bold text-orange-700 hover:underline">← Back to my courses</Link><div className="rounded-2xl border border-orange-100 bg-white p-6 shadow-sm sm:p-8"><p className="text-xs font-extrabold uppercase tracking-wider text-orange-700">{course.code}</p><h1 className="mt-3 font-[family-name:var(--font-display)] text-3xl font-extrabold">{course.title}</h1>{course.description && <p className="mt-3 max-w-2xl leading-7 text-slate-600">{course.description}</p>}</div><div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center"><h2 className="text-lg font-extrabold">Course content</h2><p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-600">Lessons and resources will appear here when they are available.</p></div></section></AppShell>;
}
