import { AssignmentForm, SaveAssignments } from "./assignment-form";
import Link from "next/link";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { assign, correctName } from "./actions";
import { inviteUser, updateUserAccess } from "@/app/dashboard/admin/actions";

type Course = {
  id: string; title: string; cw: number; override: number | null;
  lessons_total: number; lessons_completed: number;
  worksheets_total: number; worksheets_completed: number;
  class_start: string|null; class_end: string|null; start_override: string|null; end_override: string|null;
  attempts: number; present: number; absent: number; last_attempt: string | null;
};
type Student = {id:string; name:string|null; username:string|null; email:string; active:boolean; courses:Course[]; created_at:string; last_sign_in_at:string|null};
const days = ["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
const filters = ["","active","inactive","assigned","unassigned"] as const;
const input = "min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2";
const button = "rounded-lg bg-orange-700 px-4 py-2 font-semibold text-white";
const notices: Record<string,string> = {
  saved:"Course assignments and class schedule saved.",
  "assignment-error":"Assignments could not be saved. Review the current selections and retry.",
  "name-saved":"Student name saved.",
  "name-error":"Enter a valid student name."
};

export default async function Students({searchParams}:{searchParams:Promise<Record<string,string>>}){
  await requireUser(["admin"]);
  const query = await searchParams;
  const q = typeof query.q === "string" ? query.q.trim().slice(0,254) : "";
  const filter = z.enum(filters).catch("").parse(query.filter);
  const course = z.uuid().safeParse(query.course).data ?? "";
  const page = z.coerce.number().int().min(1).max(100000).catch(1).parse(query.page);
  const db = await createClient();
  const [directory,catalog] = await Promise.all([
    db.rpc("admin_student_directory",{search:q,status:filter,course:course||null,page}),
    db.from("courses").select("id,title,status").order("title"),
  ]);
  if(directory.error || catalog.error) throw Error("Student directory unavailable");
  const {rows,total} = directory.data as {rows:Student[];total:number};
  const href = (next:number) => "/admin/students?" + new URLSearchParams({q,filter,course,page:String(next)});
  return <section className="space-y-5">
    <h1 className="text-3xl font-bold">Students</h1>
    {query.message && <p role="status" className="rounded-lg bg-orange-50 p-3">{notices[query.message] ?? query.message}</p>}
    <details className="rounded-xl border bg-white p-4"><summary className="font-semibold">Invite student</summary>
      <form action={inviteUser} className="mt-3 grid gap-3 sm:grid-cols-3">
        <input className={input} required name="fullName" aria-label="Full name" placeholder="Full name"/>
        <input className={input} required type="email" name="email" aria-label="Email" placeholder="Email"/>
        <input type="hidden" name="role" value="student"/><button className={button}>Send invitation</button>
      </form>
    </details>
    <form className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[2fr_1fr_1fr_auto]">
      <input className={input} name="q" defaultValue={q} maxLength={254} placeholder="Name, username or email" aria-label="Search students"/>
      <select className={input} name="filter" defaultValue={filter} aria-label="Account status or assignment">
        {filters.map(f=><option value={f} key={f}>{f||"All students"}</option>)}
      </select>
      <select className={input} name="course" defaultValue={course} aria-label="Course">
        <option value="">All courses</option>{catalog.data.map(c=><option value={c.id} key={c.id}>{c.title}</option>)}
      </select>
      <button className={button}>Search</button>
    </form>
    <p className="text-sm text-slate-600">{total} matching {total===1?"student":"students"}</p>
    {rows.map(student=><article key={student.id} className="space-y-4 rounded-2xl border bg-white p-5 shadow-sm">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div><h2 className="text-xl font-bold">{student.name || "Name missing"}</h2>
          <p className="text-sm text-slate-600">{student.email}{student.username && " · "+student.username}</p>
          <p className="text-sm text-slate-600">Joined {new Date(student.created_at).toLocaleDateString("en-IN",{timeZone:"Asia/Kolkata"})} · {student.courses.length} assigned · {student.last_sign_in_at ? "Last sign-in " + new Date(student.last_sign_in_at).toLocaleDateString("en-IN",{timeZone:"Asia/Kolkata"}) : "No sign-in recorded"}</p>
        </div>
        <span className={"rounded-full px-3 py-1 text-sm font-bold "+(student.active?"bg-emerald-100 text-emerald-900":"bg-slate-100 text-slate-800")}>{student.active?"Active":"Inactive"}</span>
      </header>
      <ul className="grid gap-2 sm:grid-cols-2">{student.courses.map(c=>{
        const total=c.lessons_total+c.worksheets_total;
        return <li key={c.id} className="rounded-lg bg-slate-50 p-3 text-sm">
          <Link className="font-bold text-orange-800" href={"/admin/courses/"+c.id+"/students/"+student.id}>{c.title}</Link>
          <p>CW {days[(c.cw+6)%7]} · {total ? Math.round((c.lessons_completed+c.worksheets_completed)/total*100)+"% complete" : "No published work"}</p>
          <p>{c.class_start && c.class_end ? c.class_start.slice(0,5)+"–"+c.class_end.slice(0,5)+" IST" : "Class hours unset"}</p>
          <p>{c.lessons_completed}/{c.lessons_total} lessons · {c.worksheets_completed} worksheets complete · {c.attempts} attempts · {c.worksheets_total-c.worksheets_completed} pending</p>
          <p>{c.present+c.absent ? Math.round(c.present/(c.present+c.absent)*100)+"% attendance · "+c.present+" present · "+c.absent+" absent" : "No marked attendance"}</p>
        </li>;
      })}</ul>
      <Link className="font-bold text-orange-800" href={"/admin/students/"+student.id}>Student details →</Link>
      <details><summary className="cursor-pointer font-bold text-orange-800">Assign Courses</summary>
        <AssignmentForm action={assign}>
          <input type="hidden" name="student" value={student.id}/>
          {student.courses.map(c=><input key={c.id} type="hidden" name="previous" value={c.id}/>)}
          {catalog.data.map(c=>{
            const existing=student.courses.find(x=>x.id===c.id);
            return <div className="flex flex-wrap justify-between gap-2 rounded-lg border p-3" key={c.id}>
              <label className="flex items-center gap-2"><input type="checkbox" name="course" value={c.id} defaultChecked={!!existing}/>{c.title} · {c.status}</label>
              <label className="text-sm">CW day <select className={input} name={"cw-"+c.id} defaultValue={existing?.override ?? ""} aria-label={c.title+" CW day"}>
                <option value="">Inherit schedule</option>{days.map((d,i)=><option value={(i+1)%7} key={d}>{d}</option>)}
              </select></label>
              <label className="text-sm">Start <input className={input} type="time" name={"start-"+c.id} defaultValue={existing?.start_override?.slice(0,5)}/></label>
              <label className="text-sm">End <input className={input} type="time" name={"end-"+c.id} defaultValue={existing?.end_override?.slice(0,5)}/></label>
            </div>;
          })}
          {catalog.data.length ? <><p className="text-sm text-slate-600">Uncheck a course to remove access. Leave both times blank to inherit class hours. Academic records stay in the student’s history.</p><SaveAssignments/></> : <p>No courses are available to assign.</p>}
        </AssignmentForm>
      </details>
      <details><summary className="cursor-pointer text-sm font-semibold">Correct student name</summary>
        <form action={correctName} className="mt-2 flex flex-wrap gap-2"><input type="hidden" name="student" value={student.id}/>
          <input className={input} required name="fullName" maxLength={120} aria-label="Student full name" defaultValue={student.name??""}/><button className={button}>Save name</button>
        </form>
      </details>
      <details><summary className="cursor-pointer text-sm font-semibold">Change account status</summary>
        <form action={updateUserAccess} className="mt-2"><input type="hidden" name="profileId" value={student.id}/>
          <input type="hidden" name="isActive" value={String(!student.active)}/><button className={button}>{student.active?"Confirm deactivation":"Activate student"}</button>
        </form>
      </details>
    </article>)}
    {!rows.length && <p>No matching students.</p>}
    <nav aria-label="Student directory pages" className="flex flex-wrap gap-4">
      {page>1 && <Link href={href(page-1)}>← Previous</Link>}
      {page*25<total && <Link href={href(page+1)}>Next →</Link>}
    </nav>
  </section>;
}
