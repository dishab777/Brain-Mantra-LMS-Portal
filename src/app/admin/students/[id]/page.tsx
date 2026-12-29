import {consoleData} from "../../data";
import {notFound} from "next/navigation";
import Link from "next/link";
export default async function Student({params}:{params:Promise<{id:string}>}){
 const {db,students,courses}=await consoleData();
 const {id}=await params;const student=students.find(s=>s.id===id);if(!student)notFound();
 const attendance=await db.from("attendance").select("starts_at,status").eq("student_id",id).order("starts_at",{ascending:false});
 const marks=await db.rpc("admin_marks");if(attendance.error||marks.error)throw Error("Student records unavailable");
 return <section className="space-y-4"><Link href="/admin/students">← Students</Link><h1 className="text-3xl font-bold">{student.name||student.email}</h1><p>{student.email} · {student.username} · {student.active?"Active":"Inactive"}</p>
 <h2 className="font-bold">Assigned courses</h2>{courses.filter(c=>student.assigned.includes(c.id)).map(c=><p key={c.id}>{c.title}</p>)}
 <h2 className="font-bold">Attendance</h2>{attendance.data.map(r=><p key={r.starts_at}>{r.starts_at} · {r.status}</p>)}
 <h2 className="font-bold">Submissions ({student.submitted})</h2>{marks.data.filter((r:{student:string})=>r.student===id).map((r:{section:string;question:string;worksheet:string;earned:number|null;possible:number})=><p key={r.section+r.question}>{r.worksheet} · {r.earned??"Pending"} / {r.possible}</p>)}</section>;
}