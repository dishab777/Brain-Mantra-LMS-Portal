import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

type CourseSummary = {id:string;title:string;cw:number;class_start:string|null;class_end:string|null;enrolled_at:string;lessons_total:number;lessons_completed:number;worksheets_total:number;worksheets_completed:number;attempts:number;present:number;absent:number;last_attempt:string|null};
const weekdays = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
const date = (value:string) => new Date(value).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"});

export default async function Student({params}:{params:Promise<{id:string}>}){
  await requireUser(["admin"]);
  const id=z.uuid().safeParse((await params).id);
  if(!id.success)notFound();
  const db=await createClient();
  const [directory,attendance]=await Promise.all([
    db.rpc("admin_student_directory",{search:"",status:"",course:null,page:1,target:id.data}),
    db.from("attendance").select("id,starts_at,status").eq("student_id",id.data).order("starts_at",{ascending:false}).limit(50),
  ]);
  if(directory.error||attendance.error)throw Error("Student records unavailable");
  const student=directory.data.rows[0];
  if(!student)notFound();
  const courses=student.courses as CourseSummary[];
  const total=courses.reduce((sum,c)=>sum+c.lessons_total+c.worksheets_total,0);
  const complete=courses.reduce((sum,c)=>sum+c.lessons_completed+c.worksheets_completed,0);
  const present=courses.reduce((sum,c)=>sum+c.present,0);
  const absent=courses.reduce((sum,c)=>sum+c.absent,0);
  return <section className="space-y-5">
    <Link href="/admin/students" className="font-bold text-orange-800">← Students</Link>
    <header><h1 className="text-3xl font-bold">{student.name||"Name missing"}</h1>
      <p>{student.email} · {student.username||"Username unavailable"} · {student.active?"Active":"Inactive"}</p>
      <p>Joined {date(student.created_at)}{student.last_sign_in_at && " · Last sign-in "+date(student.last_sign_in_at)}</p>
    </header>
    <section className="rounded-xl border bg-white p-4"><h2 className="text-xl font-bold">Overall assigned course progress</h2>
      <p>{total ? complete+" of "+total+" published items completed" : "No published academic content"}</p>
      <p>{present+absent ? Math.round(100*present/(present+absent))+"% attendance across assigned courses · "+present+" present · "+absent+" absent" : "No marked attendance in assigned courses"}</p>
    </section>
    <h2 className="text-xl font-bold">Assigned courses</h2>
    {!courses.length && <p>No courses assigned.</p>}
    {courses.map(c=><article key={c.id} className="rounded-xl border bg-white p-4">
      <Link className="font-bold text-orange-800" href={"/admin/courses/"+c.id+"/students/"+student.id}>{c.title} · Progress and results →</Link>
      <p>CW {weekdays[c.cw]} · {c.class_start && c.class_end ? c.class_start.slice(0,5)+"–"+c.class_end.slice(0,5)+" IST" : "Class hours unset"} · Enrolled {date(c.enrolled_at)}</p>
      <p>{c.lessons_completed}/{c.lessons_total} lessons · {c.worksheets_completed}/{c.worksheets_total} worksheets · {c.attempts} attempts</p>
      {c.last_attempt && <p>Last worksheet activity {date(c.last_attempt)}</p>}
    </article>)}
    <h2 className="text-xl font-bold">Recent attendance</h2>
    {!attendance.data.length && <p>No attendance records.</p>}
    {attendance.data.map(r=><p key={r.id}>{date(r.starts_at)} · {r.status}</p>)}
  </section>;
}
