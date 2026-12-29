
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const localTime = z.union([z.literal(""), z.iso.datetime({ local: true, precision: -1 })]);
const input = z.object({
  id: z.uuid().or(z.literal("")),
  course: z.uuid().or(z.literal("")),
  title: z.string().trim().min(1).max(180),
  message: z.string().trim().min(1).max(12000),
  link: z.url({ protocol: /^https$/ }).or(z.literal("")),
  start: localTime,
  end: localTime,
});

export type Announcement = {
  id: string; course_id: string | null; title: string; message: string; link: string | null;
  pinned: boolean; published_at: string | null; expires_at: string | null; archived_at: string | null;
};

const localDateTime = (value?: string | null) => value
  ? new Date(Date.parse(value) + 330 * 60_000).toISOString().slice(0,16) : "";

async function saveAnnouncement(form: FormData) {
  "use server";
  await requireUser(["admin"]);
  const db = await createClient();
  const id = z.uuid().safeParse(form.get("id")).data;
  if (id && form.get("operation") === "archive") {
    const { data, error } = await db.from("announcements")
      .update({ archived_at: new Date().toISOString() }).eq("id", id).select("id").maybeSingle();
    revalidatePath("/dashboard/student","layout");
    redirect("/admin/announcements?message=" + (error || !data ? "failed" : "archived"));
  }
  const parsed = input.safeParse(Object.fromEntries(form));
  if (!parsed.success) redirect("/admin/announcements?message=invalid");
  const fields = parsed.data;
  if (fields.end && (!fields.start || fields.end <= fields.start)) {
    redirect("/admin/announcements?message=invalid");
  }
  const row = {
    title: fields.title, message: fields.message, course_id: fields.course || null,
    link: fields.link || null, pinned: form.has("pinned"),
    published_at: fields.start ? fields.start + ":00+05:30" : null,
    expires_at: fields.end ? fields.end + ":00+05:30" : null,
    archived_at: fields.start ? null : undefined,
  };
  const result = fields.id
    ? await db.from("announcements").update(row).eq("id",fields.id).select("id").maybeSingle()
    : await db.from("announcements").insert(row).select("id").single();
  revalidatePath("/dashboard/student","layout");
  redirect("/admin/announcements?message=" + (result.error || !result.data ? "failed" : "saved"));
}

export function AnnouncementForm({ item, courses }: { item?: Announcement; courses: { id: string; title: string }[] }) {
  return <form action={saveAnnouncement} className="mt-3 grid gap-3">
    <input type="hidden" name="id" value={item?.id ?? ""}/>
    <label className="grid gap-1">Audience<select name="course" defaultValue={item?.course_id ?? ""}>
      <option value="">Academy-wide</option>{courses.map(course => <option key={course.id} value={course.id}>{course.title}</option>)}
    </select></label>
    <label className="grid gap-1">Title<input name="title" required maxLength={180} defaultValue={item?.title}/></label>
    <label className="grid gap-1">Message<textarea name="message" required maxLength={12000} defaultValue={item?.message}/></label>
    <label className="grid gap-1">Optional HTTPS link<input name="link" type="url" defaultValue={item?.link ?? ""}/></label>
    <label className="grid gap-1">Publish at (IST, blank to keep as draft)
      <input type="datetime-local" name="start" defaultValue={localDateTime(item?.published_at)}/>
    </label>
    <label className="grid gap-1">Expires at (IST)
      <input type="datetime-local" name="end" defaultValue={localDateTime(item?.expires_at)}/>
    </label>
    <label><input name="pinned" type="checkbox" defaultChecked={item?.pinned}/> Pin announcement</label>
    <div className="flex flex-wrap gap-3">
      <button>Save announcement</button>
      {item?.published_at && !item.archived_at && <button name="operation" value="archive" formNoValidate>Unpublish and retain in history</button>}
    </div>
  </form>;
}
