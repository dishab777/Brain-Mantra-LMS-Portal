
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

type Activity = {
  sessions: {course:string;title:string;session_date:string;class_start:string;class_end:string;students:number}[];
  submissions: {id:string;course:string;worksheet:string;student_name:string|null;submitted_at:string;pending:boolean}[];
  activity: {course:string;title:string;happened_at:string;kind:string}[];
};
const when=(value:string)=>new Date(value).toLocaleString("en-IN",{timeZone:"Asia/Kolkata",dateStyle:"medium",timeStyle:"short"});

export default async function Dashboard() {
  await requireUser(["teacher"]);
  const db = await createClient();
  const [courses, students, worksheets, evaluations, activity] = await Promise.all([
    db.from("courses").select("id,title,status", {count:"exact"}).order("title").limit(6),
    db.rpc("teacher_students",{selected_course:null,search_text:""}, {count:"exact",head:true}),
    db.from("worksheets").select("id",{head:true,count:"exact"}).eq("status","published"),
    db.rpc("admin_evaluation_queue",{target_course:null,include_graded:false},{count:"exact",head:true}),
    db.rpc("teacher_dashboard_activity"),
  ]);
  if (courses.error || students.error || worksheets.error || evaluations.error || activity.error) throw Error("Teacher dashboard unavailable");
  const overview=activity.data as Activity;
  const cards = [
    {label:"Assigned courses", value:courses.count, href:"/teacher/courses"},
    {label:"Student enrollments", value:students.count, href:"/teacher/students"},
    {label:"Published worksheets", value:worksheets.count, href:"/teacher/worksheets"},
    {label:"Answers awaiting evaluation", value:evaluations.count, href:"/teacher/evaluations"},
  ];
  return <section className="space-y-5">
    <h1 className="rounded-2xl bg-gradient-to-r from-slate-950 to-indigo-900 p-7 text-3xl font-bold text-white">Teacher dashboard</h1>
    <div className="grid gap-3 sm:grid-cols-2">{cards.map(card => <Link href={card.href} key={card.href} className="rounded-xl border bg-white p-4">
      <strong className="block text-2xl">{card.value}</strong>{card.label}
    </Link>)}</div>
    <h2 className="text-xl font-bold">My courses</h2>
    {!courses.data.length && <p>Your administrator has not assigned any courses yet.</p>}
    <ul className="space-y-3">{courses.data.map(course => <li key={course.id}>
      <Link className="block rounded-xl border bg-white p-4 font-semibold text-orange-800" href={"/teacher/courses/"+course.id}>{course.title}</Link>
    </li>)}</ul>
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="rounded-xl border bg-white p-4"><h2 className="text-xl font-bold">Upcoming classwork</h2>
        {!overview.sessions.length && <p>No sessions have configured class hours in the next week.</p>}
        <ul className="divide-y">{overview.sessions.map(session=><li className="py-2" key={session.course+session.session_date+session.class_start+session.class_end}>
          <Link className="font-semibold text-orange-800" href={"/teacher/courses/"+session.course}>{session.title}</Link>
          <p>{session.session_date} · {session.class_start.slice(0,5)}–{session.class_end.slice(0,5)} IST · {session.students} enrolled</p>
        </li>)}</ul>
      </section>
      <section className="rounded-xl border bg-white p-4"><h2 className="text-xl font-bold">Recent submissions</h2>
        {!overview.submissions.length && <p>No submitted worksheets yet.</p>}
        <ul className="divide-y">{overview.submissions.map(submission=><li className="py-2" key={submission.id}>
          <Link className="font-semibold text-orange-800" href={"/teacher/evaluations?course="+submission.course+(submission.pending?"":"&graded=yes")}>{submission.worksheet}</Link>
          <p>{submission.student_name||"Student"} · {when(submission.submitted_at)} · {submission.pending?"Awaiting evaluation":"Scored"}</p>
        </li>)}</ul>
      </section>
    </div>
    <section className="rounded-xl border bg-white p-4"><h2 className="text-xl font-bold">Recent course activity</h2>
      {!overview.activity.length && <p>No lesson or worksheet activity yet.</p>}
      <ul className="divide-y">{overview.activity.map((item,index)=><li className="py-2" key={item.course+item.happened_at+index}>
        <Link className="font-semibold text-orange-800" href={"/teacher/courses/"+item.course}>{item.title}</Link>
        <p>{item.kind} · {when(item.happened_at)}</p>
      </li>)}</ul>
    </section>
  </section>;
}
