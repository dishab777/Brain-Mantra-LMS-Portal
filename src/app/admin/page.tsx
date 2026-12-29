import Link from "next/link";
import {consoleData} from "./data";
export default async function Admin(){
 const {students,courses,db}=await consoleData();
 const worksheets=await db.from("worksheets").select("id",{count:"exact",head:true}).eq("status","published");
 if(worksheets.error)throw Error("Worksheet counts unavailable");
 const marks=await db.rpc("admin_marks");
 if(marks.error)throw Error("Evaluation counts unavailable");
 const stats={"Pending evaluations":marks.data.filter((r:{earned:number|null})=>r.earned===null).length,"Registered students":students.length,"Active students":students.filter(s=>s.active).length,"Inactive students":students.filter(s=>!s.active).length,
 "Without courses":students.filter(s=>!s.assigned.length).length,"Available courses":courses.filter(c=>c.status==="published").length,
 "Enrollments":students.reduce((n,s)=>n+s.assigned.length,0),"Published worksheets":worksheets.count,"Submitted worksheets":students.reduce((n,s)=>n+s.submitted,0)};
 return <section className="space-y-6"><header className="rounded-2xl bg-linear-to-r from-slate-950 to-indigo-900 p-8 text-white"><p>BrainMantra Academy</p><h1 className="mt-2 text-3xl font-bold">Administrator console</h1></header>
 <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{Object.entries(stats).map(([label,value])=><div key={label} className="rounded-xl border bg-white p-4">{label}<strong className="block text-2xl">{value}</strong></div>)}</div>
 <nav className="flex flex-wrap gap-3">{["students","courses","content","worksheets","attendance","schedules","announcements","evaluations","settings"].map(x=><Link className="rounded-xl border bg-white p-4 font-bold capitalize text-orange-800" key={x} href={"/admin/"+x}>{x} →</Link>)}</nav></section>;
}