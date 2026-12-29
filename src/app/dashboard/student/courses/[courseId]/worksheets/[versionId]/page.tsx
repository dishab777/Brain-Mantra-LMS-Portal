import {getPortal} from "../../../../data";
import {dateTime} from "../../../../panels";
import { Answers } from "./answers";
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
  const portal=await getPortal();
  const work=portal.work.find(w=>w.id===worksheet.version_id);
  const opens=work?.opens_at && Date.parse(work.opens_at)>Date.parse(portal.now) ? dateTime(work.opens_at,portal.schedule.zone) : null;
  const result = worksheet.attempt_id ? await supabase.rpc("assessment_state", { aid: worksheet.attempt_id }) : null;
  return <AppShell role="student" name={profile.full_name}><section className="space-y-6"><Link href={`/dashboard/student/courses/${parsed.data.courseId}/worksheets`} className="text-sm font-bold text-orange-700">← Back to worksheets</Link><article className="rounded-2xl border bg-white p-6"><h1 className="text-3xl font-extrabold">{worksheet.title}</h1>{work?.due_at && <p>Due {dateTime(work.due_at,portal.schedule.zone)} · {portal.schedule.zone}</p>}{worksheet.attempt_id ? <><p className="mt-4 font-semibold text-emerald-700">{result?.data ? "Worksheet attempt" : "Access unavailable"}</p>{result?.data ? <Answers key={worksheet.attempt_id} attempt={worksheet.attempt_id} sheet={result.data} /> : <p role="alert">Answers could not be loaded. Refresh or check your course access.</p>}</> : work?.unavailable ? <p>{work.unavailable}</p> : opens ? <p>Unavailable until {opens} · {portal.schedule.zone}</p> : <><p className="mt-4 whitespace-pre-wrap text-slate-600">{work?.instructions||"This worksheet has not been started."}</p><StartButton courseId={parsed.data.courseId} versionId={parsed.data.versionId} started={false} /></>}</article></section></AppShell>;
}
