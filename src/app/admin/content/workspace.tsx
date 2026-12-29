import {ResourceLinks} from "@/components/resource-links";
import {ResourceForm} from "./resource-form";
import {saveResource} from "./resource-actions";
import {requireUser} from "@/lib/auth";
import {createClient} from "@/lib/supabase/server";
import {redirect} from "next/navigation";
async function save(form:FormData){
 "use server";
 const {profile}=await requireUser(["admin","teacher"]);
 const db=await createClient();const get=(k:string)=>String(form.get(k)||"");
 const table=get("table"),id=get("id");
 if(table!=="modules" && table!=="lessons")throw Error("Invalid operation");
 const courseFilter=get("courseFilter");
 const parentModule=table==="lessons"?await db.from("modules").select("course_id").eq("id",get("module")).single():null;
 const fields:Record<string,string|number>={title:get("title"),position:Number(get("position")),status:get("status"),...(table==="modules"?{description:get("body"),course_id:get("course")}:{body:get("body"),module_id:get("module"),course_id:parentModule?.data?.course_id})};
 const {error}=id?await db.from(table).update(fields).eq("id",id):await db.from(table).insert(fields);
 redirect("/"+profile.role+"/content?"+new URLSearchParams({course:courseFilter,message:error?"Save failed. Check the position and course.":"Saved"}));

}
export async function Content({searchParams}:{searchParams:Promise<{message?:string;course?:string;resource?:string}>}){
 await requireUser(["admin","teacher"]);
 const db=await createClient();
 const {data:courses,error}=await db.from("courses").select("id,title").order("title");
 if(error)throw Error("Courses unavailable");
 const query=await searchParams;
 const selected=courses.find(c=>c.id===query.course);
 if(!selected) return <section className="space-y-4">
  <h1 className="text-3xl font-bold">Academic content</h1>
  <form className="flex flex-wrap gap-3"><select name="course" required aria-label="Course">
    <option value="">Select a course</option>{courses.map(c=><option value={c.id} key={c.id}>{c.title}</option>)}
  </select><button>Open course</button></form>
 </section>;
 const visibleCourses=[selected];
 const [modules,lessons,files]=await Promise.all([
  db.from("modules").select("id,course_id,title,description,position,status").eq("course_id",selected.id).order("position"),
  db.from("lessons").select("id,course_id,module_id,title,body,position,status").eq("course_id",selected.id).order("position"),
  db.from("resources").select("id,file_name,lesson_id,module_id,storage_path,title,description,mime_type").eq("course_id",selected.id).order("file_name"),
 ]);
 if(modules.error||lessons.error||files.error)throw Error("Content unavailable");
 return <section className="space-y-4"><h1 className="text-3xl font-bold">Academic content</h1><p>{query.message}</p>
 {(["modules","lessons"] as const).map(table=><div key={table}><h2 className="text-xl font-bold capitalize">{table}</h2>
 {[null,...(table==="modules"?modules.data:lessons.data)].map(row=><details key={row?.id||"new"} className="rounded-xl border bg-white p-3"><summary>{row?.title||"Create "+table.slice(0,-1)}</summary>
 <form action={save} className="mt-3 grid grid-cols-1 gap-3 [&_input]:min-w-0 [&_select]:min-w-0 [&_textarea]:min-w-0"><input type="hidden" name="courseFilter" value={selected.id}/><input type="hidden" name="table" value={table}/><input type="hidden" name="id" value={row?.id||""}/>
 {table==="modules"?<select name="course" defaultValue={row?.course_id}>{visibleCourses.map(c=><option value={c.id} key={c.id}>{c.title}</option>)}</select>:<select name="module" defaultValue={row && "module_id" in row ? row.module_id : undefined}>{modules.data.map(m=><option value={m.id} key={m.id}>{m.title}</option>)}</select>}
 <input name="title" required placeholder="Title" defaultValue={row?.title}/><textarea name="body" placeholder="Description or lesson material" defaultValue={row && ("body" in row ? row.body : row.description)}/>
 <label>Position <input type="number" required min="0" name="position" defaultValue={row?.position??0}/></label><select name="status" defaultValue={row?.status}>{["draft","published","archived"].map(s=><option key={s}>{s}</option>)}</select><button>Save</button></form></details>)}</div>)}
 <h2 className="text-xl font-bold">Resources</h2>
 {query.resource && <p role="status">{resourceNotices[query.resource]}</p>}
 {[null,...files.data].map(file=><details key={file?.id ?? "new"} className="rounded-xl border bg-white p-4">
  <summary className="cursor-pointer break-words font-semibold">{file ? file.title || file.file_name : "Add resource"}</summary>
  {file && <ResourceLinks files={[file]}/>}
  <div className="mt-3"><ResourceForm action={saveResource.bind(null,selected.id)} existing={!!file}>
    <input type="hidden" name="id" value={file?.id ?? ""}/><input type="hidden" name="path" value={file?.storage_path ?? ""}/>
    <label className="grid min-w-0 grid-cols-1 gap-1">Title <input name="title" required maxLength={160} defaultValue={file?.title || file?.file_name} className="rounded-lg border p-2"/></label>
    <label className="grid min-w-0 grid-cols-1 gap-1">Description <textarea name="description" maxLength={2000} defaultValue={file?.description ?? ""} className="rounded-lg border p-2"/></label>
    <label className="grid min-w-0 grid-cols-1 gap-1">Attach to <select name="attachment" className="max-w-full rounded-lg border p-2"
      defaultValue={file?.lesson_id ? "lesson:"+file.lesson_id : file?.module_id ? "module:"+file.module_id : "course"}>
      <option value="course">Course overview</option>
      <optgroup label="Modules">{modules.data.map(module=><option key={module.id} value={"module:"+module.id}>{module.title}</option>)}</optgroup>
      <optgroup label="Lessons">{lessons.data.map(lesson=><option key={lesson.id} value={"lesson:"+lesson.id}>{lesson.title}</option>)}</optgroup>
    </select></label>
    <label className="grid min-w-0 grid-cols-1 gap-1">{file ? "Replacement file (optional)" : "File"} <input type="file" name="file" className="w-full min-w-0 max-w-full" required={!file} accept=".pdf,.docx,.xlsx,.csv,.jpg,.jpeg,.png"/></label>
    <p className="text-sm text-slate-600">PDF, Word, Excel, CSV, JPEG or PNG up to 4 MB.</p>
  </ResourceForm></div>
 </details>)}</section>;
}

const resourceNotices: Record<string,string> = {
 saved:"Resource saved.", removed:"Resource removed.",
 cleanup:"Resource updated. Storage could not confirm cleanup of the previous file.",
 invalid:"Check the resource title and attachment.",
 changed:"The resource could not be saved. Refresh and check the current attachment.",
 file:"Choose a supported file up to 4 MB.",
 upload:"The file could not be uploaded. Try again.",
};
