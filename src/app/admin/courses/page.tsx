import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createCourse, setCourseStatus } from "@/app/dashboard/admin/actions";

const weekdays=["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
const field="min-w-0 rounded-lg border p-2";

export default async function Courses(){
  await requireUser(["admin"]);
  const db=await createClient();
  const catalog=await db.rpc("admin_course_catalog");
  if(catalog.error)throw Error("Course directory unavailable");
  const courses=catalog.data as {id:string;title:string;code:string;status:string;description:string|null;updated_at:string;enrolled:number;published_lessons:number;published_worksheets:number;cw:number;inherits_cw:boolean}[];
  return <section className="space-y-5">
    <h1 className="text-3xl font-bold">All Courses</h1>
    <form className="grid gap-3 rounded-xl border bg-white p-4 sm:grid-cols-2" action={createCourse}>
      <input className={field} placeholder="Code" aria-label="Course code" required name="code"/>
      <input className={field} name="title" required placeholder="Course title" aria-label="Course title"/>
      <input className={field} name="description" placeholder="Description" aria-label="Description"/>
      <button className="rounded-lg bg-orange-700 p-2 font-semibold text-white">Create draft</button>
    </form>
    {!courses.length && <p className="rounded-xl border bg-white p-4">No courses yet. Create a draft to get started.</p>}
    {courses.map(course=>{
      return <article key={course.id} className="space-y-3 rounded-xl border bg-white p-4">
        <h2 className="text-lg font-bold"><Link className="text-orange-800 hover:underline" href={"/admin/courses/"+course.id}>{course.title} · {course.code}</Link></h2>
        <p>{course.description}</p>
        <p className="text-sm">{course.status} · {course.enrolled} enrolled · {course.published_lessons} published lessons · {course.published_worksheets} published worksheets</p>
        <p className="text-sm">CW {weekdays[course.cw]}{course.inherits_cw?" (academy default)":""} · Updated {new Date(course.updated_at).toLocaleDateString("en-IN",{timeZone:"Asia/Kolkata"})}</p>
        <details><summary className="font-semibold">Edit course</summary>
          <form action={setCourseStatus} className="mt-2 grid gap-3 sm:grid-cols-2">
            <input type="hidden" name="courseId" value={course.id}/>
            <input className={field} name="title" required defaultValue={course.title} aria-label="Course title"/>
            <textarea className={field} name="description" defaultValue={course.description??""} aria-label="Description"/>
            <select className={field} name="status" defaultValue={course.status} aria-label="Publication status">{["draft","published","archived"].map(x=><option key={x}>{x}</option>)}</select>
            <button className="rounded-lg border p-2">Save course</button>
          </form>
        </details>
      </article>;
    })}
  </section>;
}
