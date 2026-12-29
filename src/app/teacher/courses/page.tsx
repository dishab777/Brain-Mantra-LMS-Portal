
import Link from "next/link";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export default async function Courses({searchParams}:{searchParams:Promise<{q?:string;page?:string}>}) {
  await requireUser(["teacher"]);
  const query = await searchParams;
  const q = typeof query.q === "string" ? query.q.trim().slice(0,120) : "";
  const page = z.coerce.number().int().min(1).max(10000).catch(1).parse(query.page);
  const db = await createClient();
  const list = db.from("courses").select("id,title,code,status",{count:"exact"}).order("title").order("id")
    .range((page-1)*25,page*25-1);
  if (q) list.ilike("title","%"+q.replace(/[\\%_]/g,"\\$&")+"%");
  const {data,count,error} = await list;
  if (error) throw Error("Courses unavailable");
  const href = (n:number) => "/teacher/courses?"+new URLSearchParams({q,page:String(n)});
  return <section className="space-y-4">
    <h1 className="text-3xl font-bold">My courses</h1>
    <form className="flex flex-wrap gap-2"><input aria-label="Course title" name="q" defaultValue={q} maxLength={120} className="rounded-lg border p-2"/>
      <button className="rounded-lg bg-orange-700 px-4 text-white">Search</button></form>
    {!data.length && <p>No assigned courses match this search.</p>}
    <ul className="space-y-3">{data.map(course => <li key={course.id} className="rounded-xl border bg-white p-4">
      <Link href={"/teacher/courses/"+course.id} className="font-semibold text-orange-800">{course.title}</Link>
      <p>{course.code} · {course.status}</p>
    </li>)}</ul>
    <nav aria-label="Course pages" className="flex gap-4">{page>1 && <Link href={href(page-1)}>Previous</Link>}{page*25<(count??0) && <Link href={href(page+1)}>Next</Link>}</nav>
  </section>;
}
