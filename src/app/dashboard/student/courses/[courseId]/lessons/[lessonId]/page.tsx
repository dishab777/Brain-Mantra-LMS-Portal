import { ResourceLinks } from "@/components/resource-links";
import { LessonTools } from "./lesson-tools";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { AppShell } from "@/components/app-shell";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const instant = false;

export default async function StudentLessonPage({ params }: { params: Promise<{ courseId: string; lessonId: string }> }) {
  const { user, profile } = await requireUser(["student"]);
  const parsed = z.object({ courseId: z.uuid(), lessonId: z.uuid() }).safeParse(await params);
  if (!parsed.success) notFound();
  const { courseId, lessonId } = parsed.data;
  const supabase = await createClient();
  const { data: enrollment, error: enrollmentError } = await supabase.from("enrollments").select("course_id").eq("course_id", courseId).eq("student_id", user.id).maybeSingle();
  if (enrollmentError) throw new Error("Unable to check course access");
  if (!enrollment) notFound();
  const { data: course, error: courseError } = await supabase.from("courses").select("id").eq("id", courseId).eq("status", "published").maybeSingle();
  if (courseError) throw new Error("Unable to check course availability");
  if (!course) notFound();
  const { data: lesson, error: lessonError } = await supabase.from("lessons").select("title, body, modules!inner(status)").eq("id", lessonId).eq("course_id", courseId).eq("status", "published").eq("modules.status", "published").maybeSingle();
  if (lessonError) throw new Error("Unable to load lesson");
  if (!lesson) notFound();
  const [files,completion]=await Promise.all([
    supabase.from("resources").select("id, title, description, file_name, mime_type").eq("course_id",courseId).eq("lesson_id",lessonId),
    supabase.from("lesson_completions").select("lesson_id").eq("lesson_id",lessonId).maybeSingle(),
  ]);
  if(files.error||completion.error) throw Error("Lesson details unavailable");
  const { data: siblings, error: navigationError } = await supabase.from("lessons")
    .select("id, title, position, modules!inner(position, status)")
    .eq("course_id", courseId).eq("status", "published").eq("modules.status", "published");
  if (navigationError) throw new Error("Unable to load lesson navigation");
  const ordered = (siblings ?? []).sort((a, b) => {
    const am = Array.isArray(a.modules) ? a.modules[0] : a.modules;
    const bm = Array.isArray(b.modules) ? b.modules[0] : b.modules;
    return (am?.position ?? 0) - (bm?.position ?? 0) || a.position - b.position;
  });
  const index = ordered.findIndex((item) => item.id === lessonId);
  const previous = index > 0 ? ordered[index - 1] : undefined;
  const next = index >= 0 ? ordered[index + 1] : undefined;
  return <AppShell role="student" name={profile.full_name}><section className="space-y-6"><Link href={`/dashboard/student/courses/${courseId}`} className="inline-block text-sm font-bold text-orange-700 hover:underline">← Back to course</Link><article className="rounded-2xl border bg-white p-6 shadow-sm sm:p-8"><p className="text-xs font-extrabold uppercase tracking-wider text-orange-700">Lesson</p><h1 className="mt-3 font-[family-name:var(--font-display)] text-3xl font-extrabold">{lesson.title}</h1>{lesson.body ? <div className="mt-6 whitespace-pre-wrap leading-8 text-slate-700">{lesson.body}</div> : <p className="mt-6 text-slate-500">Lesson content will appear here when it is available.</p>}<ResourceLinks files={files.data}/><LessonTools lesson={lessonId} done={!!completion.data}/></article><nav aria-label="Lesson navigation" className="flex flex-wrap justify-between gap-4">{previous && <Link className="rounded-xl border bg-white p-4 font-bold text-orange-700" href={`/dashboard/student/courses/${courseId}/lessons/${previous.id}`}>Previous: {previous.title}</Link>}{next && <Link className="rounded-xl border bg-white p-4 font-bold text-orange-700" href={`/dashboard/student/courses/${courseId}/lessons/${next.id}`}>Next: {next.title}</Link>}</nav></section></AppShell>;
}
