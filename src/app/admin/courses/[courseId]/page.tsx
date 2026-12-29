import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { consoleData } from "../../data";

import { CourseScheduleForm } from "./schedule";

export const instant = false;

export default async function CourseDetails({ params, searchParams }: { params: Promise<{ courseId: string }>; searchParams: Promise<{schedule?:string}> }) {
  const parsed = z.uuid().safeParse((await params).courseId);
  if (!parsed.success) notFound();
  const { db, students, courses } = await consoleData();
  const course = courses.find((item) => item.id === parsed.data);
  if (!course) notFound();

  const [lessons, worksheets, enrollments, schedule, overrides] = await Promise.all([
    db.from("lessons").select("id", { count: "exact", head: true }).eq("course_id", course.id).eq("status", "published"),
    db.from("worksheets").select("id", { count: "exact", head: true }).eq("course_id", course.id).eq("status", "published"),
    db.from("enrollments").select("student_id, enrolled_at").eq("course_id", course.id),
    db.from("course_schedule").select("*").eq("course_id", course.id).maybeSingle(),
    db.from("course_student_schedule").select("*").eq("course_id", course.id),
  ]);
  if (lessons.error || worksheets.error || enrollments.error || schedule.error || overrides.error) throw new Error("Course details unavailable");
  const members = students.filter((student) => student.assigned.includes(course.id));

  const notice = (await searchParams).schedule;
  return <section className="space-y-6">
    <Link className="text-sm font-bold text-orange-800" href="/admin/courses">← All Courses</Link>
    <header className="rounded-2xl bg-gradient-to-r from-slate-950 to-indigo-900 p-8 text-white">
      <p className="text-sm font-bold">{course.code} · {course.status}</p>
      <h1 className="mt-2 text-3xl font-bold">{course.title}</h1>
      {course.description && <p className="mt-3">{course.description}</p>}
    </header>
    <div className="grid gap-3 sm:grid-cols-3">
      {[
        ["Enrolled students", members.length],
        ["Published lessons", lessons.count],
        ["Published worksheets", worksheets.count],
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
    </nav>
    <section className="space-y-3 rounded-xl border bg-white p-5">
      <h2 className="text-xl font-bold">CW/HW Schedule Configuration</h2>
      <p className="text-sm">Asia/Kolkata · Student/course settings take precedence over course settings and academy defaults.</p>
      {notice && <p role="status">{notice === "saved" ? "Schedule saved." : "Schedule could not be saved. Enter both class times in order or leave both blank."}</p>}
      <CourseScheduleForm course={course.id} settings={schedule.data}/>
    </section>
    <section className="rounded-xl border bg-white p-5">
      <h2 className="text-xl font-bold">Enrolled students</h2>
      {!members.length && <p className="mt-3 text-slate-600">No students are assigned to this course.</p>}
      <ul className="divide-y">
        {members.map((student) => {
          const enrollment = enrollments.data.find((item) => item.student_id === student.id);
          return <li key={student.id} className="flex flex-wrap justify-between gap-3 py-4">
            <div><Link className="font-bold text-orange-800 hover:underline" href={"/admin/courses/" + course.id + "/students/" + student.id}>{student.name || student.email}</Link>
              <p className="text-sm text-slate-600">{student.username} · {student.email}</p>
              {enrollment && <p className="text-sm text-slate-600">Enrolled {new Date(enrollment.enrolled_at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}</p>}
            </div>
            <span>{student.active ? "Active" : "Inactive"}</span>
            <details className="w-full"><summary>Individual schedule</summary>
              <CourseScheduleForm course={course.id} student={student.id} settings={overrides.data.find(row => row.student_id === student.id)}/>
            </details>
          </li>;
        })}
      </ul>
    </section>
  </section>;
}
