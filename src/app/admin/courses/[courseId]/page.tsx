import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

import { CourseScheduleForm } from "./schedule";

export const instant = false;

type Roster = {total: number; rows: {
  id: string; name: string | null; email: string; username: string | null; active: boolean;
  enrolled_at: string; cw_day: number | null; class_start: string | null; class_end: string | null;
}[]};

export default async function CourseDetails({ params, searchParams }: { params: Promise<{ courseId: string }>; searchParams: Promise<{schedule?:string; page?:string}> }) {
  const parsed = z.uuid().safeParse((await params).courseId);
  if (!parsed.success) notFound();
  await requireUser(["admin"]);
  const db = await createClient();
  const query = await searchParams;
  const page = z.coerce.number().int().min(1).max(100000).catch(1).parse(query.page);
  const courseId = parsed.data;
  const [courseRecord, lessons, worksheets, rosterResult, schedule, resources] = await Promise.all([
    db.from("courses").select("id,title,description,code,status").eq("id",courseId).maybeSingle(),
    db.from("lessons").select("id,modules!inner(status)", {count:"exact",head:true})
      .eq("course_id",courseId).eq("status","published").eq("modules.status","published"),
    db.from("worksheets").select("id", {count:"exact",head:true}).eq("course_id",courseId).eq("status","published"),
    db.rpc("admin_course_roster",{target_course:courseId,roster_page:page}),
    db.from("course_schedule").select("cw_day,class_start,class_end").eq("course_id",courseId).maybeSingle(),
    db.from("resources").select("id",{count:"exact",head:true}).eq("course_id",courseId),
  ]);
  if (courseRecord.error || lessons.error || worksheets.error || rosterResult.error || schedule.error || resources.error) {
    throw new Error("Course details unavailable");
  }
  const course = courseRecord.data;
  if (!course) notFound();
  const roster = rosterResult.data as Roster;
  const notice = query.schedule;
  const rosterLink = (next: number) => "/admin/courses/" + course.id + "?page=" + next + "#roster";
  return <section className="space-y-6">
    <Link className="text-sm font-bold text-orange-800" href="/admin/courses">← All Courses</Link>
    <header className="rounded-2xl bg-gradient-to-r from-slate-950 to-indigo-900 p-8 text-white">
      <p className="text-sm font-bold">{course.code} · {course.status}</p>
      <h1 className="mt-2 text-3xl font-bold">{course.title}</h1>
      {course.description && <p className="mt-3">{course.description}</p>}
    </header>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {[
        ["Enrolled students", roster.total],
        ["Published lessons", lessons.count],
        ["Published worksheets", worksheets.count],
        ["Resources", resources.count],
      ].map(([label, count]) => <div key={label} className="rounded-xl border bg-white p-5">
        <p>{label}</p><strong className="text-2xl">{count}</strong>
      </div>)}
    </div>
    <nav className="flex flex-wrap gap-3">
      <Link className="rounded-lg border bg-white p-3 font-bold text-orange-800" href="/admin/courses">Edit course</Link>
      <Link className="rounded-lg border bg-white p-3 font-bold text-orange-800" href={"/admin/content?course="+course.id}>Manage lessons and resources</Link>
      <Link className="rounded-lg border bg-white p-3 font-bold text-orange-800" href={"/admin/worksheets?course="+course.id}>Manage worksheets</Link>
      <Link className="rounded-lg border bg-white p-3 font-bold text-orange-800" href={"/admin/evaluations?course="+course.id}>Review submissions and evaluations</Link>
      <Link className="rounded-lg border bg-white p-3 font-bold text-orange-800" href={"/admin/students?course=" + course.id}>Manage assignments</Link>
      <Link className="rounded-lg border bg-white p-3 font-bold text-orange-800" href={"/admin/teachers?course="+course.id}>Assign teachers</Link>
    </nav>
    <section className="space-y-3 rounded-xl border bg-white p-5">
      <h2 className="text-xl font-bold">CW/HW Schedule Configuration</h2>
      <p className="text-sm">Asia/Kolkata · Student/course settings take precedence over course settings and academy defaults.</p>
      {notice && <p role="status">{notice === "saved" ? "Schedule saved." : "Schedule could not be saved. Enter both class times in order or leave both blank."}</p>}
      <CourseScheduleForm course={course.id} settings={schedule.data}/>
    </section>
    <section id="roster" className="rounded-xl border bg-white p-5">
      <h2 className="text-xl font-bold">Enrolled students</h2>
      {!roster.rows.length && <p className="mt-3 text-slate-600">{roster.total ? "No students on this page." : "No students are assigned to this course."}</p>}
      <ul className="divide-y">
        {roster.rows.map(student => <li key={student.id} className="flex flex-wrap justify-between gap-3 py-4">
            <div><Link className="font-bold text-orange-800 hover:underline" href={"/admin/courses/" + course.id + "/students/" + student.id}>{student.name || student.email}</Link>
              <p className="text-sm text-slate-600">{student.username} · {student.email}</p>
              <p className="text-sm text-slate-600">Enrolled {new Date(student.enrolled_at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}</p>
            </div>
            <span>{student.active ? "Active" : "Inactive"}</span>
            <details className="w-full"><summary>Individual schedule</summary>
              <CourseScheduleForm course={course.id} student={student.id} settings={student}/>
            </details>
          </li>
        )}
      </ul>
      <nav aria-label="Course roster pages" className="mt-3 flex flex-wrap gap-4">
        {page > 1 && <Link href={rosterLink(page - 1)}>Previous</Link>}
        {page * 25 < roster.total && <Link href={rosterLink(page + 1)}>Next</Link>}
      </nav>
    </section>
  </section>;
}
