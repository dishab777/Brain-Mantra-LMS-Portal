
import Link from "next/link";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createTeacher, saveTeacher } from "./actions";

type Teacher={id:string;name:string;email:string;active:boolean;assigned:boolean};
const notices:Record<string,string>={
  created:"Teacher account created. They can use Google with that email or request an email sign-in link.",
  saved:"Teacher access updated.", invalid:"Check the required fields.",
  failed:"The change was not saved. Check whether the account or course already exists.",
  review:"Teacher setup did not finish. Review this account before sharing sign-in instructions.",
};

export default async function Teachers({searchParams}:{searchParams:Promise<{course?:string;q?:string;page?:string;message?:string}>}) {
  await requireUser(["admin"]);
  const query=await searchParams;
  const course=z.uuid().safeParse(query.course).data??"";
  const q=typeof query.q==="string"?query.q.trim().slice(0,120):"";
  const page=z.coerce.number().int().min(1).max(10000).catch(1).parse(query.page);
  const db=await createClient();
  const [courses,list]=await Promise.all([
    db.from("courses").select("id,title").order("title"),
    db.rpc("admin_teacher_directory",{search:q,target_course:course||null},{count:"exact"}).range((page-1)*25,page*25-1),
  ]);
  if(courses.error||list.error)throw Error("Teacher administration unavailable");
  const href=(n:number)=>"/admin/teachers?"+new URLSearchParams({course,q,page:String(n)});
  return <section className="space-y-5 [&_input]:max-w-full [&_input]:rounded-lg [&_input]:border [&_input]:p-2 [&_button]:rounded-lg [&_button]:border [&_button]:px-3 [&_button]:py-2">
    <Link href="/admin/settings" className="font-semibold text-orange-800">Back to Settings</Link>
    <h1 className="text-3xl font-bold">Manage teachers</h1>
    {query.message && <p role="status">{notices[query.message]}</p>}
    <details className="rounded-xl border bg-white p-4"><summary className="font-semibold">Create teacher account</summary>
      <form action={createTeacher} className="mt-3 grid max-w-md gap-3">
        <input type="hidden" name="course" value={course}/>
        <label className="grid gap-1">Full name<input name="name" required maxLength={120}/></label>
        <label className="grid gap-1">Email address<input name="email" type="email" required maxLength={254}/></label>
        <button className="bg-orange-700 font-semibold text-white">Create teacher</button>
      </form>
    </details>
    <form className="flex flex-wrap gap-3">
      <input name="q" aria-label="Search teacher name or email" defaultValue={q} maxLength={120}/>
      <select name="course" aria-label="Choose a course for assignment" defaultValue={course} className="max-w-full rounded-lg border p-2">
        <option value="">Choose a course for assignment</option>{courses.data.map(item=><option value={item.id} key={item.id}>{item.title}</option>)}
      </select><button>Apply</button>
    </form>
    {!list.data.length && <p>No teachers match this search.</p>}
    {(list.data as Teacher[]).map(teacher=><article key={teacher.id} className="space-y-2 rounded-xl border bg-white p-4">
      <h2 className="font-bold">{teacher.name||"Name unavailable"}</h2><p>{teacher.email} · {teacher.active?"Active":"Inactive"}</p>
      {course && <p>{teacher.assigned?"Assigned to selected course":"Not assigned to selected course"}</p>}
      <form action={saveTeacher} className="flex flex-wrap gap-3">
        <input type="hidden" name="target" value={teacher.id}/><input type="hidden" name="course" value={course}/>
        {course && <button name="operation" value={teacher.assigned?"remove":"assign"}>{teacher.assigned?"Remove course assignment":"Assign to course"}</button>}
        <button name="operation" value={teacher.active?"deactivate":"activate"}>{teacher.active?"Deactivate":"Activate"}</button>
      </form>
    </article>)}
    <nav aria-label="Teacher directory pages" className="flex gap-4">{page>1 && <Link href={href(page-1)}>Previous</Link>}{page*25<(list.count??0) && <Link href={href(page+1)}>Next</Link>}</nav>
  </section>;
}
