import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { AppShell } from "@/components/app-shell";
import { attendance,courses,currentWork,getPortal } from "../data";
import { Week,Posts,Notices,Timeline,WorkList,completed,panel,dateTime } from "../panels";
import { dayKey } from "@/lib/student-week";
import { markRead } from "../read";

export const instant=false;
const areas = {attendance:"Attendance",schedule:"Schedule & deadlines",announcements:"Announcements",notifications:"Notifications",results:"Results & scoresheets"};
type Filters=Record<string,string>;

async function History({query,zone}:{query:Filters;zone:string}){
  const [history,list]=await Promise.all([attendance(),courses()]);
  const {month,from,to,course}=query;
  const rows=history.filter(r=>{
    const day=dayKey(r.starts_at,zone);
    return (!month || day.startsWith(month)) && (!from || day>=from) && (!to || day<=to) && (!course || course===r.course_id);
  });
  const field="mt-1 block w-full rounded-lg border border-slate-300 bg-white p-2";
  return <>
    <form className="grid gap-3 text-sm font-semibold sm:grid-cols-2 lg:grid-cols-4">
      <label>Course<select name="course" defaultValue={course} className={field}><option value="">All courses</option>{list.map(c=><option value={c.id} key={c.id}>{c.title}</option>)}</select></label>
      <label>Month<input type="month" name="month" defaultValue={month} className={field}/></label>
      <label>From<input type="date" name="from" defaultValue={from} className={field}/></label>
      <label>Through<input type="date" name="to" defaultValue={to} className={field}/></label>
      <button className="rounded-xl bg-orange-700 p-3 text-white">Apply filters</button>
      <Link href="/dashboard/student/attendance" className="p-3 text-center text-orange-800">All history</Link>
    </form>
    {from && to && from>to && <p role="alert">The end date must follow the start date.</p>}
    <h2 className="font-bold">{month||(!from&&!to?"All time":"Selected dates")} · {zone}</h2>
    <Timeline rows={rows}/>
    <p className="text-sm text-slate-600">Only present and absent marks count toward your percentage. Holidays and cancellations are excluded.</p>
    <ol className="border-l-2 border-slate-200 pl-4">{rows.map(r=>
      <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 py-4">
        <div><b>{list.find(c=>c.id===r.course_id)?.title}</b> {r.class_label}
          <p className="text-sm text-slate-600">{dateTime(r.starts_at,zone)}</p></div>
        <span className={"rounded-full px-3 py-1 text-sm font-bold capitalize "+(r.status==="present"?"bg-emerald-50 text-emerald-900":r.status==="absent"?"bg-red-50 text-red-800":r.status==="holiday"?"bg-amber-50 text-amber-900":"bg-blue-50 text-blue-800")}>{r.status}</span>
      </li>)}</ol>
  </>;
}

export default async function Area({params,searchParams}:{params:Promise<{area:string}>;searchParams:Promise<Filters>}){
  const {profile}=await requireUser(["student"]);
  const {area}=await params;
  if(!Object.hasOwn(areas,area)) notFound();
  const portal=await getPortal();
  const zone=portal.schedule.zone;
  const unread=portal.events.filter(e=>!e.read).length;
  return <AppShell role="student" name={profile.full_name}><section className="space-y-5">
    <h1 className="text-3xl font-extrabold">{areas[area as keyof typeof areas]}</h1>
    <div className={panel}>
      {area==="attendance" && <History query={await searchParams} zone={zone}/>}
      {area==="announcements" && <Posts posts={portal.posts} zone={zone}/>}
      {area==="notifications" && <>
        <form action={markRead} className="flex flex-wrap justify-between gap-3">
          <b>{unread} unread</b>
          <button disabled={!unread} className="font-bold text-orange-800 disabled:text-slate-500" name="event" value="all">Mark all as read</button>
        </form>
        <Notices events={portal.events} zone={zone}/>
      </>}
      {area==="results" && <WorkList portal={portal} rows={completed(portal.work)}/>}
      {area==="schedule" && <>
        <Week portal={portal}/>
        <h2 className="text-xl font-bold">Outstanding work</h2>
        <WorkList portal={portal} rows={currentWork(portal).filter(w=>!w.submitted_at)}/>
        <h2 className="text-xl font-bold">Completed work</h2>
        <WorkList portal={portal} rows={completed(portal.work)}/>
      </>}
    </div>
  </section></AppShell>;
}
