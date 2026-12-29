"use server";

import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";

export async function assign(form: FormData) {
  await requireUser(["admin"]);
  const target = z.uuid().parse(form.get("student"));
  const expected = z.array(z.uuid()).parse(form.getAll("previous"));
  const selected = z.array(z.uuid()).parse(form.getAll("course"));
  const weekdays = Object.fromEntries(selected.map(id => [id, form.get("cw-" + id) || null]));
  const hours = Object.fromEntries(selected.map(id => [id, {
    start: form.get("start-" + id) || null,
    end: form.get("end-" + id) || null,
  }]));
  const db = await createClient();
  const {error} = await db.rpc("admin_save_course_hours", {target, expected, selected, weekdays, hours});
  revalidatePath("/admin/students");
  revalidatePath("/admin/courses", "layout");
  redirect("/admin/students?message=" + (error ? "assignment-error" : "saved"));
}

export async function correctName(form: FormData) {
  await requireUser(["admin"]);
  const target = z.uuid().parse(form.get("student"));
  const full_name = z.string().trim().min(1).max(120).parse(form.get("fullName"));
  const db = await createClient();
  const {error} = await db.rpc("admin_correct_student_name", {target, full_name});
  revalidatePath("/admin/students");
  redirect("/admin/students?message=" + (error ? "name-error" : "name-saved"));
}
