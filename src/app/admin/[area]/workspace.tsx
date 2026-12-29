
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { AnnouncementForm, type Announcement } from "./announcement-form";

type Mark = {
  section:string; question:string; student_name:string; worksheet:string; prompt:string;
  answer:unknown; possible:number; earned:number|null; feedback:string|null;
};
const pageSize = 25;
const markInput = z.object({
  section:z.uuid(), question:z.uuid(), marks:z.string().regex(/^\d+(\.\d{1,2})?$/), note:z.string().trim().max(4000),
});
const notices: Record<string,string> = {
  saved:"Saved.", archived:"Announcement unpublished and retained in history.",
  failed:"Changes could not be saved. Refresh the page and check the current record.",
  invalid:"Check the entered values and publication dates.",
};

async function evaluate(filters: string, form: FormData) {
  "use server";
  const {profile} = await requireUser(["admin","teacher"]);
  const query = new URLSearchParams(filters);
  const input = markInput.safeParse({
    section:form.get("section"), question:form.get("question"), marks:form.get("marks"), note:form.get("feedback"),
  });
  if (!input.success) {
    query.set("message","invalid");
  } else {
    const db = await createClient();
    const { error } = await db.rpc("admin_evaluate",{ ...input.data, marks:Number(input.data.marks) });
    query.set("message",error ? "failed" : "saved");
    revalidatePath("/dashboard/student","layout");
  }
  redirect("/" + profile.role + "/evaluations?" + query);
}

export async function Manage({ params, searchParams }: {
  params:Promise<{area:string}>; searchParams:Promise<{message?:string;course?:string;page?:string;graded?:string}>;
}) {
  const {area} = await params;
  if (area === "schedules") redirect("/admin/students");
  if (area !== "announcements" && area !== "evaluations") notFound();
  const {profile} = await requireUser(["admin","teacher"]);

  const query = await searchParams;
  const page = z.coerce.number().int().min(1).max(100000).catch(1).parse(query.page);
  const start = (page-1)*pageSize;
  const course = z.uuid().safeParse(query.course).data;
  const graded = query.graded === "yes";
  const db = await createClient();
  const filters = new URLSearchParams({ course:course ?? "", graded:graded ? "yes" : "" });
  const href = (target: number) => "/" + profile.role + "/" + area + "?" + new URLSearchParams({ ...Object.fromEntries(filters), page:String(target) });

  const [records,catalog] = await Promise.all([
    area === "evaluations"
      ? db.rpc("admin_evaluation_queue",{ target_course:course ?? null, include_graded:graded }).range(start,start+pageSize)
      : db.from("announcements").select("id,course_id,title,message,link,pinned,published_at,expires_at,archived_at")
        .order("created_at",{ascending:false}).order("id").range(start,start+pageSize),
    db.from("courses").select("id,title").order("title"),
  ]);
  if (records.error || catalog.error) throw Error("Records unavailable");
  const action = evaluate.bind(null, filters.toString());

  return <section className="space-y-4 [&_input]:rounded-lg [&_input]:border [&_input]:p-2 [&_select]:max-w-full [&_select]:border [&_select]:p-2 [&_textarea]:rounded-lg [&_textarea]:border [&_textarea]:p-2 [&_button]:rounded-lg [&_button]:bg-orange-700 [&_button]:p-2 [&_button]:text-white">
    <h1 className="text-3xl font-bold capitalize">{area}</h1>
    {query.message && <p role="status">{notices[query.message]}</p>}
    {area === "announcements" && profile.role === "teacher" ? <ul className="space-y-3">
      {(records.data.slice(0,pageSize) as Announcement[]).map(item => <li key={item.id} className="rounded-xl border bg-white p-4">
        <h2 className="font-bold">{item.title}</h2><p className="whitespace-pre-wrap">{item.message}</p>
        {item.link && <a href={item.link} className="text-orange-800 underline">Open announcement link</a>}
      </li>)}
    </ul> : area === "announcements" ? <>
      <details className="rounded-xl border bg-white p-4"><summary className="font-semibold">Create announcement</summary>
        <AnnouncementForm courses={catalog.data}/>
      </details>
      {(records.data.slice(0,pageSize) as Announcement[]).map(item => <details key={item.id} className="rounded-xl border bg-white p-4">
        <summary className="break-words font-semibold">{item.title} · {item.archived_at ? "Archived" : item.published_at ? "Published or scheduled" : "Draft"}</summary>
        <AnnouncementForm item={item} courses={catalog.data}/>
      </details>)}
    </> : <>
      <form className="flex flex-wrap items-center gap-3">
        <label>Course <select name="course" defaultValue={course ?? ""}>
          <option value="">All courses</option>{catalog.data.map(c => <option value={c.id} key={c.id}>{c.title}</option>)}
        </select></label>
        <label><input type="checkbox" name="graded" value="yes" defaultChecked={graded}/> Include evaluated answers</label>
        <button>Apply filters</button>
      </form>
      {(records.data.slice(0,pageSize) as Mark[]).map(row => <article key={row.section+row.question} className="space-y-3 rounded-xl border bg-white p-4">
        <h2 className="break-words font-bold">{row.worksheet} · {row.student_name}</h2>
        <p className="break-words">{row.prompt}</p>
        <p className="whitespace-pre-wrap break-words">{typeof row.answer === "string" ? row.answer : JSON.stringify(row.answer)}</p>
        {row.earned === null ? <form action={action} className="grid gap-2">
          <input type="hidden" name="section" value={row.section}/><input type="hidden" name="question" value={row.question}/>
          <label>Awarded marks <input name="marks" type="number" step=".01" min="0" max={row.possible} required/> / {row.possible}</label>
          <label className="grid gap-1">Feedback<textarea name="feedback" maxLength={4000}/></label>
          <button className="justify-self-start">Release grade</button>
        </form> : <p className="whitespace-pre-wrap break-words">{row.earned} / {row.possible}{row.feedback && " · "+row.feedback}</p>}
      </article>)}
    </>}
    {!records.data.length && <p>{area === "evaluations" ? "No evaluations match these filters." : "No announcements on this page."}</p>}
    <nav aria-label="Record pages" className="flex gap-4">
      {page > 1 && <Link href={href(page-1)}>Previous</Link>}
      {records.data.length > pageSize && <Link href={href(page+1)}>Next</Link>}
    </nav>
  </section>;
}
