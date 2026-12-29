import {requireUser} from "@/lib/auth";
import {createClient} from "@/lib/supabase/server";
import {redirect} from "next/navigation";
import Link from "next/link";
import {Builder} from "./builder";
export async function Worksheets({searchParams}:{searchParams:Promise<Record<string,string>>}){
 const {profile}=await requireUser(["admin","teacher"]);
 const db = await createClient();
 const { data: courses, error: catalogError } = await db.from("courses").select("id,title").order("title");
 if(catalogError)throw Error("Courses unavailable");
 const {version,message,course}=await searchParams;
 const selected=courses.find(c=>c.id===course);
 const versionQuery=db.from("worksheet_versions").select("id,title,instructions,published_at").order("version",{ascending:false});
 if(selected)versionQuery.eq("course_id",selected.id);
 const versions=await versionQuery;
 if(versions.error)throw Error("Worksheets unavailable");
 const item=versions.data.find(v=>v.id===version);
 const preview=item?await db.rpc("admin_preview",{target:item.id}):null;
 return <section className="space-y-5"><h1 className="text-3xl font-bold">Worksheets</h1>{message&&<p>{message}</p>}<Builder courses={selected?[selected]:courses} action={save}/>
 {versions.data.map(v=><Link key={v.id} className="block rounded-xl border bg-white p-3" href={"/"+profile.role+"/worksheets?version="+v.id+(selected?"&course="+selected.id:"")}>{v.title} · Review</Link>)}
 {item&&<article className="space-y-3 rounded-xl border bg-white p-5"><h2>{item.title}</h2><p>{item.instructions}</p>{preview?.data?.map((s:{title:string;questions:{prompt:string;options:string[];marks:number}[]},i:number)=><div key={i}><b>{s.title}</b><ol>{s.questions.map((q,j)=><li key={j}>{j+1}. {q.prompt} · {q.marks} marks · {(Array.isArray(q.options) ? q.options.join(" / ") : "")}</li>)}</ol></div>)}
 <form action={save} className="flex flex-wrap items-center gap-3 [&_input]:max-w-full"><input type="hidden" name="version" value={version}/><input type="hidden" name="scope" value={selected?.id ?? ""}/><button name="op" value="publish">Publish worksheet</button> · <button name="op" value="archive">Unpublish</button></form>
 <form action={save} className="flex flex-wrap items-center gap-3 [&_input]:max-w-full"><input type="hidden" name="version" value={version}/><input type="hidden" name="scope" value={selected?.id ?? ""}/><select name="kind"><option>CW</option><option>HW</option><option>Assignment</option></select><label>Opens (IST)<input type="datetime-local" name="opens"/></label><label>Due (IST)<input type="datetime-local" name="due"/></label><button name="op" value="dates">Save dates</button></form></article>}</section>;
}
async function save(form:FormData){
 "use server";
 const {profile}=await requireUser(["admin","teacher"]);const db=await createClient();
 const get=(k:string)=>String(form.get(k)||"");const op=get("op");let version=get("version");let error;
 if(op==="dates"){
 const stamp=(k:string)=>get(k)?new Date(get(k)+"+05:30").toISOString():null;
 ({error}=await db.from("worksheet_dates").upsert({version_id:version,kind:get("kind"),opens_at:stamp("opens"),due_at:stamp("due")}));
 }else if(op==="publish"||op==="archive"){
 ({error}=await db.rpc("admin_publish",{version_id:version,visible:op==="publish"}));
 }else{
 const result=await db.rpc("admin_build_worksheet",{course:get("course"),title:get("title"),instructions:get("instructions"),sections:JSON.parse(get("sections"))});
 error=result.error;version=result.data;
 }
 redirect("/"+profile.role+"/worksheets?"+new URLSearchParams({
  version:version||"", course:get("scope")||get("course"), message:error?"Check worksheet configuration":"Saved",
 }));
}
