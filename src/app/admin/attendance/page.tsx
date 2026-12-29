import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { dayKey } from "@/lib/student-week";
import { z } from "zod";
import { AttendanceForm, type Session } from "./form";
import { markAttendance } from "./save";

const field = "rounded-lg border border-slate-300 bg-white px-3 py-2";

export default async function Attendance({searchParams}:{searchParams:Promise<Record<string,string>>}){
  await requireUser(["admin"]);
  const query = await searchParams;
  const date = z.iso.date().safeParse(query.date).data ?? dayKey(new Date().toISOString(),"Asia/Kolkata");
  const course = z.uuid().safeParse(query.course).data;
  const student = z.uuid().safeParse(query.student).data;
  const db = await createClient();
  const nextDate = new Date(Date.parse(date + "T00:00:00Z") + 86_400_000).toISOString().slice(0,10);
  let history = db.from("attendance").select("id,student_id,course_id,starts_at,status")
    .gte("starts_at",date+"T00:00:00+05:30")
    .lt("starts_at",nextDate+"T00:00:00+05:30").order("starts_at");
  if(course) history=history.eq("course_id",course);
  if(student) history=history.eq("student_id",student);
  const [roster,records,students,courses] = await Promise.all([
    db.rpc("admin_attendance_roster",{session_date:date}),
    history,db.rpc("admin_students"),db.from("courses").select("id,title").order("title"),
  ]);
  if(roster.error || records.error || students.error || courses.error) throw Error("Attendance unavailable");
  const rows = roster.data as Session[];
  const studentNames = new Map<string,string>(students.data.map((s:{id:string;name:string|null;email:string})=>[s.id,s.name||s.email]));
  const courseNames = new Map(courses.data.map(c=>[c.id,c.title]));
  const present = records.data.filter(r=>r.status==="present").length;
  const absent = records.data.filter(r=>r.status==="absent").length;
  return <section className="space-y-5">
    <h1 className="text-3xl font-extrabold">Attendance</h1>
    <form className="flex flex-wrap items-end gap-3 rounded-xl border bg-white p-4">
      <label className="grid gap-1">Class date · India Standard Time<input className={field} type="date" name="date" required defaultValue={date}/></label>
      <button className="rounded-lg bg-slate-900 px-4 py-2 font-bold text-white">Show sessions</button>
    </form>
    <h2 className="text-xl font-bold">Sessions on {date}</h2>
    <p className="text-sm text-slate-600">Active students in published courses appear when their scheduled CW day matches the date. Unmarked sessions are left blank.</p>
    <p>{rows.filter(r=>r.status==="present").length} present · {rows.filter(r=>r.status==="absent").length} absent · {rows.filter(r=>!r.status||r.status==="scheduled").length} unmarked</p>
    <AttendanceForm key={date} date={date} rows={rows} action={markAttendance}/>
    <section className="space-y-3 rounded-xl border bg-white p-4">
      <h2 className="text-xl font-bold">Attendance history</h2>
      <form className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1">Date<input name="date" type="date" className={field} defaultValue={date}/></label>
        <label className="grid gap-1">Student<select className={field} name="student" defaultValue={student??""}><option value="">All students</option>{Array.from(studentNames,([id,name])=><option value={id} key={id}>{name}</option>)}</select></label>
        <label className="grid gap-1">Course<select className={field} name="course" defaultValue={course??""}><option value="">All courses</option>{courses.data.map(c=><option value={c.id} key={c.id}>{c.title}</option>)}</select></label>
        <button className="rounded-lg border px-4 py-2">Filter history</button>
      </form>
      <p>{present} present · {absent} absent{present+absent>0 && " · "+Math.round(present/(present+absent)*100)+"% attendance"}</p>
      {!records.data.length && <p>No attendance recorded for this selection.</p>}
      <ul className="divide-y">{records.data.map(r=><li key={r.id} className="py-2">
        {studentNames.get(r.student_id)||r.student_id} · {courseNames.get(r.course_id)||r.course_id} · {r.status}
      </li>)}</ul>
    </section>
  </section>;
}
