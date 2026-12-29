import {consoleData} from "../data";
import {requireUser} from "@/lib/auth";
import {createClient} from "@/lib/supabase/server";
import {redirect} from "next/navigation";
async function save(form:FormData){
 "use server";
 await requireUser(["admin"]);
 const db=await createClient();const get=(k:string)=>String(form.get(k)||"");
 const table=get("table"),id=get("id");
 if(!["modules","lessons","resources"].includes(table))throw Error("Invalid operation");
 let error;
 if(table==="resources"){
 if(get("remove")){({error}=await db.from("resources").delete().eq("id",id));}
 else{
 const file=form.get("file");if(!(file instanceof File)||!file.size)throw Error("Choose a file");
 const lesson=await db.from("lessons").select("course_id").eq("id",get("lesson")).single();
 if(!lesson.data)throw Error("Invalid lesson");
 const course=lesson.data.course_id;const path=course+"/"+crypto.randomUUID();
 const upload=await db.storage.from("lesson-files").upload(path,file,{contentType:file.type});
 if(upload.error)error=upload.error;
 else{
 const row={lesson_id:get("lesson"),course_id:course,storage_path:path,file_name:file.name,mime_type:file.type,byte_size:file.size};
 ({error}=id?await db.from("resources").update(row).eq("id",id):await db.from("resources").insert(row));
 }
 }
 }else{
 const parentModule=table==="lessons"?await db.from("modules").select("course_id").eq("id",get("module")).single():null;
 const fields:Record<string,string|number>={title:get("title"),position:Number(get("position")),status:get("status"),...(table==="modules"?{description:get("body"),course_id:get("course")}:{body:get("body"),module_id:get("module"),course_id:parentModule?.data?.course_id})};
 ({error}=id?await db.from(table).update(fields).eq("id",id):await db.from(table).insert(fields));
 }
 redirect("/admin/content?message="+(error?"Save+failed.+Check+file+type,+position+and+course.":"Saved"));
}
export default async function Content({searchParams}:{searchParams:Promise<{message?:string;course?:string}>}){
 const {db,courses}=await consoleData();
 const query=await searchParams;
 const selected=courses.find(c=>c.id===query.course);
 const visibleCourses=selected?[selected]:courses;
 const modulesQuery=db.from("modules").select("*").order("position");
 const lessonsQuery=db.from("lessons").select("*").order("position");
 const resourcesQuery=db.from("resources").select("id,file_name,lesson_id,storage_path");
 if(selected){modulesQuery.eq("course_id",selected.id);lessonsQuery.eq("course_id",selected.id);resourcesQuery.eq("course_id",selected.id);}
 const [modules,lessons,files]=await Promise.all([modulesQuery,lessonsQuery,resourcesQuery]);
 if(modules.error||lessons.error||files.error)throw Error("Content unavailable");
 return <section className="space-y-4"><h1 className="text-3xl font-bold">Academic content</h1><p>{query.message}</p>
 {(["modules","lessons"] as const).map(table=><div key={table}><h2 className="text-xl font-bold capitalize">{table}</h2>
 {[null,...(table==="modules"?modules.data:lessons.data)].map(row=><details key={row?.id||"new"} className="rounded-xl border bg-white p-3"><summary>{row?.title||"Create "+table.slice(0,-1)}</summary>
 <form action={save} className="mt-3 grid gap-3"><input type="hidden" name="table" value={table}/><input type="hidden" name="id" value={row?.id||""}/>
 {table==="modules"?<select name="course" defaultValue={row?.course_id}>{visibleCourses.map(c=><option value={c.id} key={c.id}>{c.title}</option>)}</select>:<select name="module" defaultValue={row?.module_id}>{modules.data.map(m=><option value={m.id} key={m.id}>{m.title}</option>)}</select>}
 <input name="title" required placeholder="Title" defaultValue={row?.title}/><textarea name="body" placeholder="Description or lesson material" defaultValue={row?.body||row?.description}/>
 <label>Position <input type="number" required min="0" name="position" defaultValue={row?.position??0}/></label><select name="status" defaultValue={row?.status}>{["draft","published","archived"].map(s=><option key={s}>{s}</option>)}</select><button>Save</button></form></details>)}</div>)}
 <h2 className="font-bold">Lesson resources</h2>{[null,...files.data].map(f=><form action={save} key={f?.id||"new"} className="grid gap-2 rounded-xl border bg-white p-3"><b>{f?.file_name||"Upload resource"}</b><input type="hidden" name="table" value="resources"/><input type="hidden" name="id" value={f?.id||""}/><select name="lesson" defaultValue={f?.lesson_id}>{lessons.data.map(l=><option value={l.id} key={l.id}>{l.title}</option>)}</select><input type="file" name="file" accept=".pdf,.docx,.xlsx,.csv,.jpg,.png"/><button>{f?"Replace":"Upload"}</button>{f&&<button name="remove" value="1">Remove from lesson</button>}</form>)}</section>;
}