"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type StartState = { message: string };

export async function startWorksheet(_previous: StartState, formData: FormData): Promise<StartState> {
  await requireUser(["student"]);
  const parsed = z.object({ courseId: z.uuid(), versionId: z.uuid() }).safeParse({
    courseId: formData.get("courseId"), versionId: formData.get("versionId"),
  });
  if (!parsed.success) return { message: "This worksheet is unavailable." };
  const supabase = await createClient();
  const { data: available, error: listError } = await supabase.rpc("student_course_worksheets", { target_course: parsed.data.courseId });
  if (listError || !available?.some((item: { version_id: string }) => item.version_id === parsed.data.versionId)) return { message: "This worksheet is unavailable." };
  // The function derives the student from the session and rechecks authorization.
  const { data, error } = await supabase.rpc("start_or_resume_worksheet", { target_version: parsed.data.versionId });
  if (error || !data?.length) return { message: "The worksheet could not be opened. Check your access or try again." };
  redirect(`/dashboard/student/courses/${parsed.data.courseId}/worksheets/${parsed.data.versionId}`);
}
