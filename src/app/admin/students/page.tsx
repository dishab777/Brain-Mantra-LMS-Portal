import Link from "next/link";
import {consoleData} from "../data";
import {assign} from "./actions";
import {inviteUser,updateUserAccess} from "@/app/dashboard/admin/actions";
export default async function Students({searchParams}:{searchParams:Promise<Record<string,string>>}){
 const {students,courses}=await consoleData();
 const {q="",filter="",course="",message}=await searchParams;
 const rows=students.filter(s=>[s.name,s.email,s.username].join(" ").toLowerCase().includes(q.toLowerCase()) &&
 (!course||s.assigned.includes(course)) && (!filter||({active:s.active,inactive:!s.active,assigned:!!s.assigned.length,unassigned:!s.assigned.length}[filter])));
 return <section className="space-y-5"><h1 className="text-3xl font-bold">Students</h1>
 {message&&<p role="status">{message}</p>}
 <details className="rounded-xl border bg-white p-4"><summary>Invite student</summary><form action={inviteUser} className="mt-3 flex flex-wrap gap-3">
 <input required name="fullName" aria-label="Full name" placeholder="Full name"/><input required type="email" name="email" aria-label="Email" placeholder="Email"/><input type="hidden" name="role" value="student"/><button>Send invitation</button></form></details>
 <form className="flex flex-wrap gap-3"><input name="q" defaultValue={q} placeholder="Search name, email or username" aria-label="Search students"/>
 <select name="filter" defaultValue={filter} aria-label="Status">{["","active","inactive","assigned","unassigned"].map(f=><option value={f} key={f}>{f||"All students"}</option>)}</select>
 <select name="course" defaultValue={course} aria-label="Course"><option value="">All courses</option>{courses.map(c=><option value={c.id} key={c.id}>{c.title}</option>)}</select><button>Filter</button></form>
 {rows.map(s=><article key={s.id} className="space-y-2 rounded-2xl border bg-white p-5"><h2 className="text-xl font-bold">{s.name||s.email}</h2>
 <p>{s.username} · {s.email} · {s.active?"Active":"Inactive"}</p><Link href={"/admin/students/"+s.id} className="font-bold text-orange-800">Student details →</Link><p>{s.assigned.length} courses · {s.submitted} submissions</p>
 <p>{courses.filter(c=>s.assigned.includes(c.id)).map(c=>c.title).join(", ")}</p>
 <details><summary className="font-bold text-orange-800">Assign courses</summary><form action={assign} className="space-y-2 p-3">
 <input type="hidden" name="student" value={s.id}/>{s.assigned.map(id=><input type="hidden" key={id} name="previous" value={id}/>)}
 {courses.map(c=><label className="block" key={c.id}><input type="checkbox" name="course" value={c.id} defaultChecked={s.assigned.includes(c.id)}/> {c.title} · {c.status}</label>)}
 {courses.length?<button className="rounded-lg bg-orange-700 px-4 py-2 text-white">Save changes</button>:<Link href="/admin/courses">Create the first course</Link>}</form></details>
 <form action={updateUserAccess}><input type="hidden" name="profileId" value={s.id}/><input type="hidden" name="isActive" value={String(!s.active)}/><button>{s.active?"Deactivate":"Activate"}</button></form></article>)}
 {!rows.length&&<p>No matching students.</p>}</section>;
}