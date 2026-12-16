"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAppUrl } from "@/lib/app-url";

const userInput = z.object({ email: z.email(), fullName: z.string().trim().min(2).max(120), role: z.enum(["teacher", "student"]) });
const courseInput = z.object({ code: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{2,24}$/), title: z.string().trim().min(2).max(120), description: z.string().trim().max(1000).optional() });
const uuid = z.string().uuid();
const academySettingsInput = z.object({ timezone: z.string().trim().min(3).max(64), passingPercentage: z.coerce.number().min(0).max(100), cwDay: z.coerce.number().int().min(0).max(6), restDay: z.coerce.number().int().min(0).max(6), followCwDay: z.enum(["true", "false"]) });

function message(path: string, text: string) { redirect(`${path}?message=${encodeURIComponent(text)}`); }

export async function inviteUser(formData: FormData) {
  await requireUser(["admin"]);
  const data = userInput.safeParse({ email: formData.get("email"), fullName: formData.get("fullName"), role: formData.get("role") });
  if (!data.success) return message("/dashboard/admin/users", "Please provide a valid name, email, and role.");
  const admin = createAdminClient();
  const { data: invited, error } = await admin.auth.admin.inviteUserByEmail(data.data.email, { data: { full_name: data.data.fullName }, redirectTo: `${getAppUrl()}/auth/callback` });
  if (error || !invited.user) return message("/dashboard/admin/users", error?.message ?? "Unable to create the invitation.");
  const invitedUser = invited.user;
  const { error: profileError } = await admin.from("profiles").update({ role: data.data.role, full_name: data.data.fullName }).eq("id", invitedUser.id);
  if (profileError) message("/dashboard/admin/users", "Invitation created, but the role could not be assigned.");
  await admin.from("audit_events").insert({ action: "user.invited", entity_type: "profile", entity_id: invitedUser.id });
  revalidatePath("/dashboard/admin/users"); message("/dashboard/admin/users", "Invitation sent.");
}

export async function createCourse(formData: FormData) {
  const { user } = await requireUser(["admin"]);
  const data = courseInput.safeParse({ code: formData.get("code"), title: formData.get("title"), description: formData.get("description") || undefined });
  if (!data.success) return message("/dashboard/admin/courses", "Use a course code with letters, numbers, or hyphens.");
  const supabase = await createClient();
  const { error } = await supabase.from("courses").insert({ code: data.data.code, title: data.data.title, description: data.data.description ?? null, created_by: user.id });
  if (error) message("/dashboard/admin/courses", error.code === "23505" ? "That course code already exists." : "Unable to create the course.");
  await supabase.from("audit_events").insert({ actor_id: user.id, action: "course.created", entity_type: "course" });
  revalidatePath("/dashboard/admin/courses"); message("/dashboard/admin/courses", "Draft course created.");
}

export async function setCourseStatus(formData: FormData) {
  const { user } = await requireUser(["admin"]); const courseId = uuid.safeParse(formData.get("courseId")); const status = z.enum(["draft", "published", "archived"]).safeParse(formData.get("status"));
  if (!courseId.success || !status.success) return message("/dashboard/admin/courses", "Invalid course update.");
  const supabase = await createClient(); await supabase.from("courses").update({ status: status.data }).eq("id", courseId.data);
  await supabase.from("audit_events").insert({ actor_id: user.id, action: `course.${status.data}`, entity_type: "course", entity_id: courseId.data });
  revalidatePath("/dashboard/admin/courses");
}

export async function assignTeacher(formData: FormData) {
  const { user } = await requireUser(["admin"]); const courseId = uuid.safeParse(formData.get("courseId")); const teacherId = uuid.safeParse(formData.get("teacherId"));
  if (!courseId.success || !teacherId.success) return message("/dashboard/admin/courses", "Select a valid teacher and course.");
  const supabase = await createClient(); const { error } = await supabase.from("course_teachers").upsert({ course_id: courseId.data, teacher_id: teacherId.data });
  if (error) message("/dashboard/admin/courses", "Unable to assign teacher.");
  await supabase.from("audit_events").insert({ actor_id: user.id, action: "course.teacher_assigned", entity_type: "course", entity_id: courseId.data }); revalidatePath("/dashboard/admin/courses");
}

export async function enrollStudent(formData: FormData) {
  const { user } = await requireUser(["admin"]); const courseId = uuid.safeParse(formData.get("courseId")); const studentId = uuid.safeParse(formData.get("studentId"));
  if (!courseId.success || !studentId.success) return message("/dashboard/admin/courses", "Select a valid student and course.");
  const supabase = await createClient(); const { error } = await supabase.from("enrollments").upsert({ course_id: courseId.data, student_id: studentId.data });
  if (error) message("/dashboard/admin/courses", "Unable to enroll student.");
  await supabase.from("audit_events").insert({ actor_id: user.id, action: "course.student_enrolled", entity_type: "course", entity_id: courseId.data }); revalidatePath("/dashboard/admin/courses");
}

export async function updateAcademySettings(formData: FormData) {
  const { user } = await requireUser(["admin"]);
  const data = academySettingsInput.safeParse({ timezone: formData.get("timezone"), passingPercentage: formData.get("passingPercentage"), cwDay: formData.get("cwDay"), restDay: formData.get("restDay"), followCwDay: formData.get("followCwDay") ?? "false" });
  if (!data.success) return message("/dashboard/admin/settings", "Please check the academy settings.");
  const supabase = await createClient(); const hwRestDay = data.data.followCwDay === "true" ? data.data.cwDay : data.data.restDay;
  const { error } = await supabase.from("academy_settings").update({ timezone: data.data.timezone, default_passing_percentage: data.data.passingPercentage, cw_day: data.data.cwDay, hw_rest_day: hwRestDay }).eq("id", true);
  if (error) return message("/dashboard/admin/settings", "Unable to update academy settings.");
  await supabase.from("audit_events").insert({ actor_id: user.id, action: "academy.settings_updated", entity_type: "academy_settings" });
  revalidatePath("/dashboard/admin/settings"); message("/dashboard/admin/settings", "Academy settings saved.");
}

export async function updateUserAccess(formData: FormData) {
  const { user } = await requireUser(["admin"]); const profileId = uuid.safeParse(formData.get("profileId")); const role = z.enum(["admin", "teacher", "student"]).safeParse(formData.get("role")); const isActive = z.enum(["true", "false"]).safeParse(formData.get("isActive"));
  if (!profileId.success || !role.success || !isActive.success) return message("/dashboard/admin/users", "Invalid user update.");
  if (profileId.data === user.id && (role.data !== "admin" || isActive.data === "false")) return message("/dashboard/admin/users", "You cannot remove your own administrator access.");
  const supabase = await createClient(); const { error } = await supabase.from("profiles").update({ role: role.data, is_active: isActive.data === "true" }).eq("id", profileId.data);
  if (error) return message("/dashboard/admin/users", "Unable to update this user.");
  await supabase.from("audit_events").insert({ actor_id: user.id, action: isActive.data === "true" ? "user.activated" : "user.deactivated", entity_type: "profile", entity_id: profileId.data }); revalidatePath("/dashboard/admin/users"); message("/dashboard/admin/users", "User access updated.");
}

export async function removeTeacher(formData: FormData) {
  const { user } = await requireUser(["admin"]); const courseId = uuid.safeParse(formData.get("courseId")); const teacherId = uuid.safeParse(formData.get("teacherId")); if (!courseId.success || !teacherId.success) return message("/dashboard/admin/courses", "Invalid teacher removal.");
  const supabase = await createClient(); await supabase.from("course_teachers").delete().eq("course_id", courseId.data).eq("teacher_id", teacherId.data); await supabase.from("audit_events").insert({ actor_id: user.id, action: "course.teacher_removed", entity_type: "course", entity_id: courseId.data }); revalidatePath("/dashboard/admin/courses");
}

export async function removeEnrollment(formData: FormData) {
  const { user } = await requireUser(["admin"]); const courseId = uuid.safeParse(formData.get("courseId")); const studentId = uuid.safeParse(formData.get("studentId")); if (!courseId.success || !studentId.success) return message("/dashboard/admin/courses", "Invalid enrollment removal.");
  const supabase = await createClient(); await supabase.from("enrollments").delete().eq("course_id", courseId.data).eq("student_id", studentId.data); await supabase.from("audit_events").insert({ actor_id: user.id, action: "course.student_removed", entity_type: "course", entity_id: courseId.data }); revalidatePath("/dashboard/admin/courses");
}
