
"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const mimeTypes = new Set([
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/csv", "image/jpeg", "image/png",
]);

const fields = z.object({
  id: z.uuid().or(z.literal("")),
  course: z.uuid(),
  attachment: z.string().regex(/^(course|(?:module|lesson):[\da-f-]{36})$/i),
  title: z.string().trim().min(1).max(160),
  description: z.string().trim().max(2000),
});

export async function saveResource(courseId: string, form: FormData) {
  const { user, profile } = await requireUser(["admin","teacher"]);
  const db = await createClient();
  const bucket = db.storage.from("lesson-files");
  const get = (key: string) => String(form.get(key) ?? "");
  const go = (notice: string): never => redirect(
    "/" + profile.role + "/content?" + new URLSearchParams({ course: courseId, resource: notice }),
  );
  if (!z.uuid().safeParse(courseId).success) return go("invalid");

  const id = get("id");
  const path = get("path");
  const removing = get("operation") === "remove";
  if (id && (!z.uuid().safeParse(id).success || !path.startsWith(courseId + "/"))) return go("invalid");
  if (removing) {
    if (!id) return go("invalid");
    const { data, error } = await db.from("resources").delete()
      .eq("id", id).eq("course_id", courseId).eq("storage_path", path).select("storage_path").maybeSingle();
    if (error || !data) return go("changed");
    const cleanup = await bucket.remove([data.storage_path]);
    return go(cleanup.error || !cleanup.data?.length ? "cleanup" : "removed");
  }

  const parsed = fields.safeParse({
    id, course: courseId, attachment: get("attachment"), title: get("title"),
    description: get("description"),
  });
  if (!parsed.success) return go("invalid");
  const attrs = parsed.data;
  const [scope, scopeId] = attrs.attachment.split(":");
  const file = form.get("file");
  const uploading = file instanceof File && file.size > 0;
  if (!id && !uploading) return go("file");
  if (uploading && (file.size > 4_000_000 || !mimeTypes.has(file.type))) return go("file");
  const row = {
    course_id: attrs.course,
    module_id: scope === "module" ? scopeId : null,
    lesson_id: scope === "lesson" ? scopeId : null,
    title: attrs.title,
    description: attrs.description || null,
  };

  const newPath = uploading ? courseId + "/" + crypto.randomUUID() : null;
  if (newPath && uploading) {
    const { error } = await bucket.upload(newPath, file, { contentType: file.type, upsert: false });
    if (error) return go("upload");
  }

  const values = newPath && uploading
    ? { ...row, storage_path: newPath, file_name: file.name, mime_type: file.type, byte_size: file.size }
    : row;
  const saved = id
    ? await db.from("resources").update(values).eq("id", id).eq("course_id", courseId).eq("storage_path", path).select("id").maybeSingle()
    : await db.from("resources").insert({ ...values, created_by: user.id }).select("id").single();
  if (saved.error || !saved.data) {
    // Storage RLS also guards against deleting a blob if a request succeeded before its response was lost.
    if (newPath) await bucket.remove([newPath]);
    return go("changed");
  }
  if (id && newPath) {
    const cleanup = await bucket.remove([path]);
    if (cleanup.error || !cleanup.data?.length) return go("cleanup");
  }
  return go("saved");
}
