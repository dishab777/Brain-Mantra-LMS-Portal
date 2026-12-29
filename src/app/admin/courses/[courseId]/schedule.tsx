import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
type Settings = { cw_day: number | null; class_start: string | null; class_end: string | null };

async function save(course: string, student: string | null, form: FormData) {
  "use server";
  await requireUser(["admin"]);
  const field = z.union([z.literal(""), z.string().regex(/^[0-6]$/)]);
  const time = z.union([z.literal(""), z.string().regex(/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/)]);
  const input = z.object({day: field, start: time, end: time}).safeParse(Object.fromEntries(form));
  const path = "/admin/courses/" + z.uuid().parse(course);
  if (!input.success) redirect(path + "?schedule=invalid");
  const {day, start, end} = input.data;
  if (Boolean(start) !== Boolean(end) || (start && start >= end)) redirect(path + "?schedule=invalid");
  const db = await createClient();
  const values = {course_id: course, cw_day: day === "" ? null : Number(day), class_start: start || null, class_end: end || null};
  const result = student
    ? await db.from("course_student_schedule").upsert({...values, student_id: z.uuid().parse(student)})
    : await db.from("course_schedule").upsert(values);
  revalidatePath("/dashboard/student", "layout");
  redirect(path + (result.error ? "?schedule=error" : "?schedule=saved"));
}

export function CourseScheduleForm({course, student = null, settings}: {course: string; student?: string | null; settings?: Settings | null}) {
  return <form action={save.bind(null, course, student)} className="flex flex-wrap items-end gap-3">
    <label className="grid gap-1">CW day
      <select className="rounded-lg border p-2" name="day" defaultValue={settings?.cw_day ?? ""}>
        <option value="">Inherit schedule</option>
        {days.map((day, index) => <option key={day} value={(index + 1) % 7}>{day}</option>)}
      </select>
    </label>
    <label className="grid gap-1">Class starts <input className="rounded-lg border p-2" type="time" name="start" defaultValue={settings?.class_start?.slice(0,5)}/></label>
    <label className="grid gap-1">Class ends <input className="rounded-lg border p-2" type="time" name="end" defaultValue={settings?.class_end?.slice(0,5)}/></label>
    <button className="rounded-lg bg-orange-700 px-4 py-2 font-bold text-white">Save schedule</button>
  </form>;
}
