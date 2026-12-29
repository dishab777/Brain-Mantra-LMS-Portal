
import Link from "next/link";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

type Student = { student: string; course: string; student_name: string | null; course_title: string; enrolled_at: string };

export default async function Students({searchParams}:{searchParams:Promise<{q?:string;course?:string;page?:string}>}) {
  await requireUser(["teacher"]);
  const query = await searchParams;
  const q = typeof query.q === "string" ? query.q.trim().slice(0,120) : "";
  const course = z.uuid().safeParse(query.course).data ?? "";
  const page = z.coerce.number().int().min(1).max(10000).catch(1).parse(query.page);
  const db = await createClient();
  const [students,courses] = await Promise.all([
    db.rpc("teacher_students",{selected_course:course||null,search_text:q},{count:"exact"}).range((page-1)*25,page*25-1),
    db.from("courses").select("id,title").order("title"),
  ]);
  if (students.error || courses.error) throw Error("Student roster unavailable");
  const href = (n:number) => "/teacher/students?"+new URLSearchParams({q,course,page:String(n)});
  return <section className="space-y-4">
    <h1 className="text-3xl font-bold">Students</h1>
    <form className="flex flex-wrap gap-2"><input aria-label="Student name" name="q" defaultValue={q} maxLength={120} className="max-w-full rounded-lg border p-2"/>
      <select aria-label="Filter by course" name="course" className="max-w-full rounded-lg border p-2" defaultValue={course}>
       <option value="">All assigned courses</option>{courses.data.map(c => <option key={c.id} value={c.id}>{c.title}</option>)}
      </select><button className="rounded-lg bg-orange-700 px-4 text-white">Search</button></form>
    <ul className="space-y-3">{(students.data as Student[]).map(student => <li key={student.course+student.student} className="rounded-xl border bg-white p-4">
      <Link className="font-semibold text-orange-800" href={"/teacher/courses/"+student.course+"/students/"+student.student}>{student.student_name ?? "Name unavailable"}</Link>
      <p>{student.course_title}</p></li>)}</ul>
    {!students.data.length && <p>No students match these filters.</p>}
    <nav aria-label="Student pages" className="flex gap-4">{page>1 && <Link href={href(page-1)}>Previous</Link>}{page*25<(students.count??0) && <Link href={href(page+1)}>Next</Link>}</nav>
  </section>;
}
