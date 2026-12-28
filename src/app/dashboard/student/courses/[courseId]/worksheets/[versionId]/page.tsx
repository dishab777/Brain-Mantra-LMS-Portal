import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { AppShell } from "@/components/app-shell";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { StartButton } from "../start-button";

export const instant = false;
export default async function WorksheetEntry({ params }: { params: Promise<{ courseId: string; versionId: string }> }) {
  const { profile } = await requireUser(["student"]);
  const parsed = z.object({ courseId: z.uuid(), versionId: z.uuid() }).safeParse(await params);
  if (!parsed.success) notFound();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("student_course_worksheets", { target_course: parsed.data.courseId });
  if (error) throw new Error("Unable to load worksheet");
  const worksheet = data?.find((item: { version_id: string }) => item.version_id === parsed.data.versionId);
  if (!worksheet) notFound();
  return <AppShell role="student" name={profile.full_name}><section className="space-y-6"><Link href={`/dashboard/student/courses/${parsed.data.courseId}/worksheets`} className="text-sm font-bold text-orange-700">← Back to worksheets</Link><article className="rounded-2xl border bg-white p-6"><h1 className="text-3xl font-extrabold">{worksheet.title}</h1>{worksheet.attempt_id ? <><p className="mt-4 font-semibold text-emerald-700">Attempt in progress</p><p className="mt-3 text-sm text-slate-600">Worksheet questions and responses are not available yet.</p></> : <><p className="mt-4 text-slate-600">This worksheet has not been started.</p><StartButton courseId={parsed.data.courseId} versionId={parsed.data.versionId} started={false} /></>}</article></section></AppShell>;
}
