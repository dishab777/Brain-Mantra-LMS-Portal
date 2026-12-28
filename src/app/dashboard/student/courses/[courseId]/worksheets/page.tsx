import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { AppShell } from "@/components/app-shell";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { StartButton } from "./start-button";

export const instant = false;

export default async function StudentWorksheets({ params }: { params: Promise<{ courseId: string }> }) {
  const { profile } = await requireUser(["student"]);
  const parsed = z.uuid().safeParse((await params).courseId);
  if (!parsed.success) notFound();
  const supabase = await createClient();
  const { data: course, error: courseError } = await supabase.from("courses").select("title").eq("id", parsed.data).eq("status", "published").maybeSingle();
  if (courseError) throw new Error("Unable to load course");
  if (!course) notFound();
  const { data: worksheets, error } = await supabase.rpc("student_course_worksheets", { target_course: parsed.data });
  return <AppShell role="student" name={profile.full_name}><section className="space-y-6"><Link className="text-sm font-bold text-orange-700" href={`/dashboard/student/courses/${parsed.data}`}>← Back to course</Link><div><p className="text-sm text-slate-600">{course.title}</p><h1 className="text-3xl font-extrabold">Worksheets</h1></div>{error ? <p role="alert" className="rounded-xl bg-red-50 p-5 text-red-800">Worksheets could not be loaded. Please try again.</p> : !worksheets?.length ? <p className="rounded-xl border bg-white p-6 text-slate-600">No worksheets are available yet.</p> : <div className="grid gap-4 md:grid-cols-2">{worksheets.map((worksheet: { version_id: string; title: string; attempt_id: string | null; started_at: string | null }) => <article key={worksheet.version_id} className="rounded-xl border bg-white p-6"><h2 className="text-lg font-bold">{worksheet.title}</h2><p className="mt-2 text-sm text-slate-600">{worksheet.attempt_id ? "Previously opened" : "Not started"}</p>{worksheet.attempt_id ? <Link className="mt-4 inline-block font-bold text-orange-700" href={`/dashboard/student/courses/${parsed.data}/worksheets/${worksheet.version_id}`}>Resume or view results</Link> : <StartButton courseId={parsed.data} versionId={worksheet.version_id} started={!!worksheet.attempt_id} />}</article>)}</div>}</section></AppShell>;
}
