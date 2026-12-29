import { ResourceLinks } from "@/components/resource-links";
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
  const [{ data: modules, error: moduleError }, resources] = await Promise.all([
    supabase.from("modules").select("id, title, description, position, lessons(id, title, position, lesson_completions(lesson_id))").eq("course_id", parsed.data).eq("status", "published").eq("lessons.status", "published").order("position"),
    supabase.from("resources").select("id,title,file_name,description,mime_type,module_id")
      .eq("course_id",parsed.data).is("lesson_id",null).order("file_name"),
  ]);
  const files = resources.data ?? [];


  return <AppShell role="student" name={profile.full_name}><section className="space-y-6"><Link href="/dashboard/student" className="inline-block text-sm font-bold text-orange-700 hover:underline">← Back to my courses</Link><div className="rounded-2xl border border-orange-100 bg-white p-6 shadow-sm sm:p-8"><p className="text-xs font-extrabold uppercase tracking-wider text-orange-700">{course.code}</p><h1 className="mt-3 font-[family-name:var(--font-display)] text-3xl font-extrabold">{course.title}</h1>{course.description && <p className="mt-3 max-w-2xl leading-7 text-slate-600">{course.description}</p>}</div><Link href={`/dashboard/student/courses/${parsed.data}/worksheets`} className="inline-block rounded-xl bg-orange-600 px-5 py-3 font-bold text-white hover:bg-orange-700">View worksheets</Link><ResourceLinks files={files.filter(file => file.module_id === null)}/>{resources.error && <p role="alert">Resources could not be loaded.</p>}{moduleError ? <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-6 text-red-800">Course content could not be loaded. Please try again later.</div> : !modules?.length ? <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center"><h2 className="text-lg font-extrabold">Course content</h2><p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-600">Lessons and resources will appear here when they are available.</p></div> : <div className="space-y-5">{modules.map((module) => <section key={module.id} className="rounded-2xl border bg-white p-6"><h2 className="text-xl font-extrabold">{module.title}</h2>{module.description && <p className="mt-2 text-sm leading-6 text-slate-600">{module.description}</p>}<ResourceLinks files={files.filter(file => file.module_id === module.id)}/><div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-3">{[...(module.lessons ?? [])].sort((a, b) => a.position - b.position).map((lesson) => <Link key={lesson.id} href={`/dashboard/student/courses/${parsed.data}/lessons/${lesson.id}`} className="rounded-xl border border-slate-200 p-4 font-bold text-slate-800 hover:border-orange-300 hover:text-orange-700">{lesson.title} {lesson.lesson_completions?.length ? " · Completed" : ""} <span aria-hidden="true">→</span></Link>)}</div>{!module.lessons?.length && <p className="mt-5 text-sm text-slate-500">No lessons have been published in this module yet.</p>}</section>)}</div>}</section></AppShell>;
}
