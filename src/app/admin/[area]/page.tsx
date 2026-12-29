import {notFound,redirect} from "next/navigation";
import {consoleData} from "../data";
import {requireUser} from "@/lib/auth";
import {createClient} from "@/lib/supabase/server";
import {revalidatePath} from "next/cache";
const areas=["attendance","schedules","announcements","evaluations"];
async function save(area:string,form:FormData){
 "use server";
 await requireUser(["admin"]);
 const db=await createClient();
 const get=(key:string)=>String(form.get(key)||"").trim();
 const time=(key:string)=>get(key)?new Date(get(key)+"+05:30").toISOString():null;
 let error;
 if(area==="attendance"){
  ({error}=await db.from("attendance").upsert({student_id:get("student"),course_id:get("course"),status:get("status"),starts_at:time("start")},{onConflict:"course_id,student_id,starts_at"}));
 }else if(area==="schedules"){
  ({error}=await db.from("student_schedule").upsert({student_id:get("student"),cw_day:get("day")||null,hw_rest_day:get("rest")||null,class_start:get("start")||null,class_end:get("end")||null}));
 }else if(area==="announcements"){
 const row={title:get("title"),message:get("message"),course_id:get("course")||null,published_at:time("start"),expires_at:time("end"),link:get("link")||null};
 ({error}=get("id")?await db.from("announcements").update(row).eq("id",get("id")):await db.from("announcements").insert(row));
 }else if(area==="evaluations"){
 ({error}=await db.rpc("admin_evaluate",{section:get("section"),question:get("question"),marks:get("marks"),note:get("feedback")}));
 }else notFound();
 revalidatePath("/admin","layout");
 redirect("/admin/"+area+"?message="+(error?"Save+failed.+Check+values+and+enrollment.":"Saved"));
}
type Mark={student:string;course:string;worksheet:string;prompt:string;answer:unknown;section:string;question:string;possible:number;earned:number|null;feedback:string};
export default async function Manage({params,searchParams}:{params:Promise<{area:string}>;searchParams:Promise<{message?:string}>}){
 const {area}=await params;if(!areas.includes(area))notFound();
 const {students,courses,db}=await consoleData();
 const table=area==="schedules"?"student_schedule":area;
 const result=area==="evaluations"?await db.rpc("admin_marks"):await db.from(table).select("*").limit(1000);
 if(result.error)throw Error("Records unavailable");
 const action=save.bind(null,area),student=<label>Student<select required name="student">{students.map(s=><option key={s.id} value={s.id}>{s.name||s.email} · {s.username}</option>)}</select></label>;
 const course=<label>Course<select name="course">{area==="announcements"&&<option value="">Academy-wide</option>}{courses.map(c=><option key={c.id} value={c.id}>{c.title}</option>)}</select></label>;
 return <section className="space-y-4 [&_input]:rounded-lg [&_input]:border [&_input]:p-2 [&_select]:border [&_select]:p-2 [&_button]:rounded-lg [&_button]:bg-orange-700 [&_button]:p-2 [&_button]:text-white">
 <h1 className="text-3xl font-bold capitalize">{area}</h1><p role="status">{(await searchParams).message}</p>
 {area!=="evaluations"&&<form action={action} className="grid max-w-lg gap-3 rounded-xl border bg-white p-5">
 {area!=="announcements"&&student}{area!=="schedules"&&course}
 {area==="attendance"&&<><label>Session start (IST)<input type="datetime-local" name="start" required/></label><select name="status">{["present","absent","excused","scheduled","cancelled","holiday"].map(v=><option key={v}>{v}</option>)}</select></>}
 {area==="schedules"&&<>{["day","rest"].map(key=><label key={key}>{key==="day"?"CW day":"HW rest day"}<select name={key}><option value="">Follow default</option>{["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"].map((v,i)=><option key={v} value={i}>{v}</option>)}</select></label>)}<label>Class start <input type="time" name="start"/></label><label>Class end <input type="time" name="end"/></label></>}
 {area==="announcements"&&<><select name="id"><option value="">New announcement</option>{result.data.map((r:{id:string;title:string})=><option value={r.id} key={r.id}>Replace {r.title}</option>)}</select><input name="title" required placeholder="Title"/><textarea name="message" required placeholder="Announcement"/><input name="link" type="url" placeholder="Optional HTTPS link"/><label>Publish at (IST, blank for draft)<input type="datetime-local" name="start"/></label><label>Expires (IST)<input type="datetime-local" name="end"/></label></>}
 <button>Save</button></form>}
 {!result.data.length&&<p>No records yet.</p>}
 {area==="evaluations"?(result.data as Mark[]).map(r=><article key={r.section+r.question} className="rounded-xl border bg-white p-4"><b>{r.worksheet} · {students.find(s=>s.id===r.student)?.name}</b><p>{r.prompt}</p><p>{JSON.stringify(r.answer)}</p>{r.earned===null?<form action={action}><input type="hidden" name="section" value={r.section}/><input type="hidden" name="question" value={r.question}/><input name="marks" type="number" step=".01" min="0" max={r.possible} required aria-label="Awarded marks"/> / {r.possible}<textarea name="feedback" placeholder="Feedback"/><button>Release grade</button></form>:<p>{r.earned} / {r.possible} · {r.feedback}</p>}</article>):
 result.data.map((r:Record<string,string>)=><article key={r.id||r.student_id} className="rounded-xl border bg-white p-4"><b>{r.title||students.find(s=>s.id===r.student_id)?.name}</b><p>{courses.find(c=>c.id===r.course_id)?.title} {r.status} {r.starts_at} {r.class_start} {r.class_end}</p><p>{r.message}</p></article>)}</section>;
}