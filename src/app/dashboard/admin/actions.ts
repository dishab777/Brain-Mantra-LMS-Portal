"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAppUrl } from "@/lib/app-url";

const userInput = z.object({ email: z.email(), fullName: z.string().trim().min(2).max(120), role: z.literal("student") });
const courseInput = z.object({ code: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{2,24}$/), title: z.string().trim().min(2).max(120), description: z.string().trim().max(1000).optional() });
const uuid = z.string().uuid();
const academySettingsInput = z.object({ timezone: z.string().trim().min(3).max(64), passingPercentage: z.coerce.number().min(0).max(100), cwDay: z.coerce.number().int().min(0).max(6), restDay: z.coerce.number().int().min(0).max(6), followCwDay: z.enum(["true", "false"]) });

function message(path: string, text: string) { redirect(`${path}?message=${encodeURIComponent(text)}`); }

export async function inviteUser(formData: FormData) {
  await requireUser(["admin"]);
  const data = userInput.safeParse({ email: formData.get("email"), fullName: formData.get("fullName"), role: formData.get("role") });
  if (!data.success) return message("/admin/students", "Please provide a valid name, email, and role.");
  const admin = createAdminClient();
  const { data: invited, error } = await admin.auth.admin.inviteUserByEmail(data.data.email, { data: { full_name: data.data.fullName }, redirectTo: `${getAppUrl()}/auth/callback` });
  if (error || !invited.user) return message("/admin/students", error?.message ?? "Unable to create the invitation.");
  const invitedUser = invited.user;
  const { error: profileError } = await admin.from("profiles").update({ role: data.data.role, full_name: data.data.fullName }).eq("id", invitedUser.id);
  if (profileError) message("/admin/students", "Invitation created, but the role could not be assigned.");
  await admin.from("audit_events").insert({ action: "user.invited", entity_type: "profile", entity_id: invitedUser.id });
  revalidatePath("/admin/students"); message("/admin/students", "Invitation sent.");
}

export async function createCourse(formData: FormData) {
  const { user } = await requireUser(["admin"]);
  const data = courseInput.safeParse({ code: formData.get("code"), title: formData.get("title"), description: formData.get("description") || undefined });
  if (!data.success) return message("/admin/courses", "Use a course code with letters, numbers, or hyphens.");
  const supabase = await createClient();
  const { error } = await supabase.from("courses").insert({ code: data.data.code, title: data.data.title, description: data.data.description ?? null, created_by: user.id });
  if (error) message("/admin/courses", error.code === "23505" ? "That course code already exists." : "Unable to create the course.");
  await supabase.from("audit_events").insert({ actor_id: user.id, action: "course.created", entity_type: "course" });
  revalidatePath("/admin/courses"); message("/admin/courses", "Draft course created.");
}

export async function setCourseStatus(formData: FormData) {
  const { user } = await requireUser(["admin"]); const courseId = uuid.safeParse(formData.get("courseId")); const status = z.enum(["draft", "published", "archived"]).safeParse(formData.get("status"));
  if (!courseId.success || !status.success) return message("/admin/courses", "Invalid course update.");
  const supabase = await createClient(); const result=await supabase.from("courses").update({status:status.data,title:String(formData.get("title")||"").trim(),description:String(formData.get("description")||"")}).eq("id",courseId.data); if(result.error)throw Error("Course update failed");
  await supabase.from("audit_events").insert({ actor_id: user.id, action: `course.${status.data}`, entity_type: "course", entity_id: courseId.data });
  revalidatePath("/admin/courses");
}

export async function enrollStudent(formData: FormData) {
  const { user } = await requireUser(["admin"]); const courseId = uuid.safeParse(formData.get("courseId")); const studentId = uuid.safeParse(formData.get("studentId"));
  if (!courseId.success || !studentId.success) return message("/admin/courses", "Select a valid student and course.");
  const supabase = await createClient(); const { error } = await supabase.from("enrollments").upsert({ course_id: courseId.data, student_id: studentId.data });
  if (error) message("/admin/courses", "Unable to enroll student.");
  await supabase.from("audit_events").insert({ actor_id: user.id, action: "course.student_enrolled", entity_type: "course", entity_id: courseId.data }); revalidatePath("/admin/courses");
}

export async function updateAcademySettings(formData: FormData) {
  const { user } = await requireUser(["admin"]);
  const data = academySettingsInput.safeParse({ timezone: formData.get("timezone"), passingPercentage: formData.get("passingPercentage"), cwDay: formData.get("cwDay"), restDay: formData.get("restDay"), followCwDay: formData.get("followCwDay") ?? "false" });
  if (!data.success) return message("/admin/settings", "Please check the academy settings.");
  const supabase = await createClient(); const hwRestDay = data.data.followCwDay === "true" ? data.data.cwDay : data.data.restDay;
  const { error } = await supabase.from("academy_settings").update({ timezone: data.data.timezone, default_passing_percentage: data.data.passingPercentage, cw_day: data.data.cwDay, hw_rest_day: hwRestDay }).eq("id", true);
  if (error) return message("/admin/settings", "Unable to update academy settings.");
  await supabase.from("audit_events").insert({ actor_id: user.id, action: "academy.settings_updated", entity_type: "academy_settings" });
  revalidatePath("/admin/settings"); message("/admin/settings", "Academy settings saved.");
}

export async function updateUserAccess(formData: FormData) {
  const { user } = await requireUser(["admin"]); const profileId = uuid.safeParse(formData.get("profileId")); const isActive = z.enum(["true", "false"]).safeParse(formData.get("isActive"));
  if (!profileId.success || !isActive.success) return message("/admin/students", "Invalid user update.");
  if (profileId.data === user.id) return message("/admin/students", "You cannot remove your own administrator access.");
  const supabase = await createClient(); const { error } = await supabase.from("profiles").update({ is_active: isActive.data === "true" }).eq("id", profileId.data).eq("role","student");
  if (error) return message("/admin/students", "Unable to update this user.");
  await supabase.from("audit_events").insert({ actor_id: user.id, action: isActive.data === "true" ? "user.activated" : "user.deactivated", entity_type: "profile", entity_id: profileId.data }); revalidatePath("/admin/students"); message("/admin/students", "User access updated.");
}

export async function removeEnrollment(formData: FormData) {
  const { user } = await requireUser(["admin"]); const courseId = uuid.safeParse(formData.get("courseId")); const studentId = uuid.safeParse(formData.get("studentId")); if (!courseId.success || !studentId.success) return message("/admin/courses", "Invalid enrollment removal.");
  const supabase = await createClient(); await supabase.from("enrollments").delete().eq("course_id", courseId.data).eq("student_id", studentId.data); await supabase.from("audit_events").insert({ actor_id: user.id, action: "course.student_removed", entity_type: "course", entity_id: courseId.data }); revalidatePath("/admin/courses");
}
