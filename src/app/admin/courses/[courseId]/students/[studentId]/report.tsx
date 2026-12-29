import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

type Attempt = {id:string;title:string;version:number;submitted_at:string|null;pending:number;earned:number|null;possible:number|null;pass_threshold:number|null;started_at:string};
const days = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
const date = (value:string) => new Date(value).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"});

export async function Report({params}:{params:Promise<{courseId:string;studentId:string}>}){
  const ids=z.object({courseId:z.uuid(),studentId:z.uuid()}).safeParse(await params);
  if(!ids.success)notFound();
  const {courseId,studentId}=ids.data;
  const {profile}=await requireUser(["admin","teacher"]);
  const db=await createClient();
  const [courseRecord,studentRecord]=await Promise.all([
    db.from("courses").select("id,title").eq("id",courseId).maybeSingle(),
    profile.role==="teacher"
      ? db.rpc("teacher_students",{selected_course:courseId,search_text:"",selected_student:studentId}).maybeSingle<{student_name:string|null}>()
      : db.rpc("admin_course_student",{target_student:studentId}).maybeSingle<{name:string|null;email:string}>(),
  ]);
  if(courseRecord.error||studentRecord.error)throw Error("Course progress unavailable");
  const course=courseRecord.data;
  const student=studentRecord.data;
  if(!course||!student)notFound();
  const progress=await db.rpc("admin_course_progress",{target_course:courseId,target_student:studentId});
  if(progress.error?.code==="42501")notFound();
  if(progress.error||!progress.data)throw Error("Course progress unavailable");
  const data=progress.data;
  const displayName="name" in student ? student.name||student.email : student.student_name||"Student";
  const total=data.lessons_total+data.worksheets_total;
  const completed=data.lessons_completed+data.worksheets_completed;
  const sessions=data.present+data.absent;
  const history=data.history as Attempt[];
  const submitted=history.filter(attempt=>attempt.submitted_at);
  const pending=submitted.filter(attempt=>attempt.pending>0);
  const evaluated=submitted.filter(attempt=>attempt.pending===0 && attempt.possible!==null);
  const latest=[...evaluated].sort((a,b)=>Date.parse(b.submitted_at!)-Date.parse(a.submitted_at!))[0];
  return <section className="space-y-5">
    <Link href={"/"+profile.role+"/courses/"+course.id} className="font-bold text-orange-800">← {course.title}</Link>
    <h1 className="text-3xl font-bold">{displayName} · Course progress</h1>
    <div className="rounded-xl border bg-white p-5">
      <p>{total ? Math.round(completed/total*100)+"% complete" : "No published academic content"}</p>
      <p>Lessons {data.lessons_completed} / {data.lessons_total} · Worksheets {data.worksheets_completed} / {data.worksheets_total}</p>
      <p>CW on {days[data.cw]} · {data.attempts} attempts</p>
      <p>{submitted.length} submitted · {pending.length} awaiting evaluation · {evaluated.length} evaluated</p>
      {latest?.possible ? <p>Latest result {((latest.earned ?? 0)*100/latest.possible).toFixed(2)}%</p> : null}
      {data.last_attempt && <p>Latest worksheet activity {date(data.last_attempt)}</p>}
    </div>
    <h2 className="text-xl font-bold">Worksheet history</h2>
    {!data.history.length && <p>No attempts recorded.</p>}
    {history.map(attempt=>{
      const earned=attempt.earned??0;
      const score=attempt.possible ? earned/attempt.possible*100 : null;
      const status=!attempt.submitted_at?"In progress":attempt.pending?"Awaiting evaluation":
        score===null||attempt.pass_threshold===null?"Submitted":
        earned*100>=attempt.possible!*attempt.pass_threshold?"Evaluated · Pass":"Evaluated · Fail";
      return <article className="rounded-xl border bg-white p-4" key={attempt.id}>
        <h3 className="font-bold">{attempt.title} · Version {attempt.version}</h3>
        <p>{status} · Started {date(attempt.started_at)}</p>
        {attempt.possible!==null && <p>{earned} / {attempt.possible} marks{status!=="Awaiting evaluation" && score!==null && " · "+score.toFixed(2)+"%"}</p>}
      </article>;
    })}
    <h2 className="text-xl font-bold">Attendance</h2>
    <p>{sessions ? Math.round(data.present/sessions*100)+"% attendance" : "No marked sessions"} · {data.present} present · {data.absent} absent</p>
    <ul>{(data.attendance as {starts_at:string;status:string}[]).map(row=><li key={row.starts_at}>{date(row.starts_at)} · {row.status}</li>)}</ul>
  </section>;
}
