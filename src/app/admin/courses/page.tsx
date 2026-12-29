import Link from "next/link";
import {consoleData} from "../data";
import {createCourse,setCourseStatus} from "@/app/dashboard/admin/actions";
export default async function Courses(){
 const {courses,students}=await consoleData();
 return <section className="space-y-5"><h1 className="text-3xl font-bold">All Courses</h1>
 <form className="flex flex-wrap gap-3 rounded-xl border bg-white p-4" action={createCourse}><input placeholder="Code" required name="code"/><input name="title" required placeholder="Course title"/><input name="description" placeholder="Description"/><button>Create draft</button></form>
 {courses.map(c=><article key={c.id} className="rounded-xl border bg-white p-4"><h2 className="font-bold"><Link className="text-orange-800 hover:underline" href={"/admin/courses/"+c.id}>{c.title} · {c.code}</Link></h2><p>{c.description}</p>
 <form action={setCourseStatus}><input type="hidden" name="courseId" value={c.id}/><input name="title" required defaultValue={c.title} aria-label="Course title"/><textarea name="description" defaultValue={c.description} aria-label="Description"/><select name="status" defaultValue={c.status}>{["draft","published","archived"].map(x=><option key={x}>{x}</option>)}</select><button>Save status</button></form>
 <details><summary>Enrolled students ({students.filter(s=>s.assigned.includes(c.id)).length})</summary>{students.filter(s=>s.assigned.includes(c.id)).map(s=><p key={s.id}>{s.name||s.email}</p>)}</details></article>)}</section>;
}