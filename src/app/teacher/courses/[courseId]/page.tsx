
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const days = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
type Member = {id:string;name:string|null;active:boolean;cw:number;effective_start:string|null;effective_end:string|null};

export default async function Course({params,searchParams}: {
  params:Promise<{courseId:string}>;searchParams:Promise<{page?:string}>;
}) {
  await requireUser(["teacher"]);
  const id=z.uuid().safeParse((await params).courseId);
  if (!id.success) notFound();
  const db=await createClient();
  const {data:course,error}=await db.from("courses").select("id,title,code,description,status").eq("id",id.data).maybeSingle();
  if(error)throw Error("Course unavailable");
  if(!course)notFound();
  const page=z.coerce.number().int().min(1).max(10000).catch(1).parse((await searchParams).page);
  const [roster,modules,worksheets,settings] = await Promise.all([
    db.rpc("admin_course_roster",{target_course:course.id,roster_page:page}),
    db.from("modules").select("id,title,status,lessons(id,title,status)").eq("course_id",course.id).order("position"),
    db.from("worksheets").select("id,title,status").eq("course_id",course.id).order("title").limit(25),
    db.from("course_schedule").select("cw_day,class_start,class_end").eq("course_id",course.id).maybeSingle(),
  ]);
  if(roster.error?.code==="42501")notFound();
  if(roster.error||modules.error||worksheets.error||settings.error)throw Error("Course details unavailable");
  const {rows,total}=roster.data as {rows:Member[];total:number};
  const href=(n:number)=>"/teacher/courses/"+course.id+"?page="+n+"#roster";
  return <section className="space-y-5">
    <Link href="/teacher/courses" className="font-semibold text-orange-800">Back to My Courses</Link>
    <header className="rounded-2xl bg-gradient-to-r from-slate-950 to-indigo-900 p-7 text-white">
      <p>{course.code} · {course.status}</p><h1 className="text-3xl font-bold">{course.title}</h1>
      {course.description && <p className="mt-2 whitespace-pre-wrap">{course.description}</p>}
    </header>
    <nav aria-label="Course tools" className="flex flex-wrap gap-3">
      {[[ "content","Lessons and resources"],["worksheets","Worksheet builder"],["evaluations","Evaluations"]].map(([path,label]) =>
        <Link className="rounded-lg border bg-white px-3 py-2 font-semibold text-orange-800" key={path} href={"/teacher/"+path+"?course="+course.id}>{label}</Link>)}
    </nav>
    <p>{settings.data?.cw_day != null ? "Course classwork day · "+days[settings.data.cw_day] : "Classwork uses the effective student schedule."}</p>
    <section id="roster" className="space-y-3 rounded-xl border bg-white p-4">
      <h2 className="text-xl font-bold">Course roster · {total}</h2>
      {!rows.length && <p>No enrolled students on this page.</p>}
      <ul className="divide-y">{rows.map(student => <li key={student.id} className="py-3">
        <Link href={"/teacher/courses/"+course.id+"/students/"+student.id} className="font-semibold text-orange-800">{student.name||"Name unavailable"}</Link>
        <p>{student.active?"Active":"Inactive"} · CW {days[student.cw]}{student.effective_start && student.effective_end && " · "+student.effective_start.slice(0,5)+"–"+student.effective_end.slice(0,5)+" IST"}</p>
      </li>)}</ul>
      <nav aria-label="Roster pages" className="flex gap-4">{page>1 && <Link href={href(page-1)}>Previous</Link>}{page*25<total && <Link href={href(page+1)}>Next</Link>}</nav>
    </section>
    <section className="rounded-xl border bg-white p-4"><h2 className="text-xl font-bold">Modules and lessons</h2>
      {!modules.data.length && <p>No modules yet.</p>}
      {modules.data.map(module => <div key={module.id} className="mt-3"><p className="font-semibold">{module.title} · {module.status}</p>
        <ul className="ml-4 list-disc">{module.lessons.map(lesson => <li key={lesson.id}>{lesson.title} · {lesson.status}</li>)}</ul>
      </div>)}
    </section>
    <section className="rounded-xl border bg-white p-4"><h2 className="text-xl font-bold">Worksheets</h2>
      {!worksheets.data.length && <p>No worksheets yet.</p>}
      <ul>{worksheets.data.map(sheet => <li key={sheet.id}>{sheet.title} · {sheet.status}</li>)}</ul>
    </section>
  </section>;
}
