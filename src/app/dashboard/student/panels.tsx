import Link from "next/link";
import { attendanceStats, dueLabel, weekly } from "@/lib/student-week";
import { calculateAssessmentResult } from "@/lib/assessment/scoring";
import type { Portal, Work, Post, RecordRow, Notice } from "./data";
import { markRead } from "./read";

export const root="/dashboard/student";
export const panel="min-w-0 space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm";
const link="font-bold text-orange-800 hover:underline";
export function dateTime(date:string,zone:string){
  return new Date(date).toLocaleString("en-IN",{timeZone:zone,dateStyle:"medium",timeStyle:"short"});
}
export function Panel({title,to,children}:{title:string;to:string;children:React.ReactNode}){
  return <section className={panel}><h2 className="text-lg font-extrabold"><Link className="hover:text-orange-800" href={root+to}>{title} →</Link></h2>{children}</section>;
}
export function Timeline({rows}:{rows:RecordRow[]}){
  const stats=attendanceStats(rows);
  return rows.length ? <div>
    <strong className="text-2xl text-blue-900">{stats.percent}</strong>
    <p className="mt-1 text-sm text-slate-600">{stats.scheduled} scheduled · {stats.present} attended · {stats.absent} missed</p>
    <p className="mt-2 text-sm">Latest record · <b className="capitalize">{rows[0].status}</b></p>
  </div> : <p>No attendance recorded for this period.</p>;
}
export function Week({portal,compact=false}:{portal:Portal;compact?:boolean}){
  if (portal.course_schedules) return <div className="space-y-4">
    {portal.course_schedules.length === 0 && <p>No published courses are assigned.</p>}
    {portal.course_schedules.map(schedule => {
      const days = weekly(schedule, portal.now);
      const due = portal.work.find(w => w.course === schedule.course && !w.submitted_at && w.due_at && Date.parse(w.due_at) >= Date.parse(portal.now));
      return <article key={schedule.course} className="space-y-2 text-sm">
        <h3 className="font-bold">{schedule.title}</h3>
        {(compact ? days.slice(0,1) : days.slice(0,7)).map(day => <p key={day.day}>
          {day.day} · {[day.cw && "CW (" + day.hours + ")", day.hw && "HW"].filter(Boolean).join(" · ") || "Rest day"}
        </p>)}
        {due?.due_at && <Link className={link} href={path(due)}>Next deadline · {due.title} · {dateTime(due.due_at, schedule.zone)}</Link>}
        {!portal.work.some(w => w.course === schedule.course && (w.kind === "CW" || w.kind === "HW")) && <p>No published classwork or homework yet.</p>}
      </article>;
    })}
    <p className="text-sm text-slate-600">Asia/Kolkata</p>
  </div>;
  const days=weekly(portal.schedule,portal.now);
  const next=days.find(d=>d.cw&&!d.ended);
  const due=portal.work.find(w=>!w.submitted_at && w.due_at && Date.parse(w.due_at)>=Date.parse(portal.now));
  return <>
    <div className="space-y-2 text-sm">
      <p><b>Next classwork</b> · {next?.day} · {next?.hours}</p>
      <p><b>Homework day</b> · {days.find(d=>d.hw)?.day}</p>
      <p><b>Next deadline</b> · {due?.due_at ? <Link className={link} href={path(due)}>{due.title} · {dateTime(due.due_at,portal.schedule.zone)}</Link> : "None scheduled"}</p>
      <p className="text-slate-600">{portal.schedule.zone} · Weekly pattern</p>
    </div>
    {!compact && <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7">{days.slice(0,7).map((d,i)=>
      <div key={d.day} className={"rounded-xl p-3 text-sm "+(d.cw?"bg-blue-50 text-blue-900":"bg-slate-50")}>
        <b>{i===0?"Today · ":""}{d.day}</b>
        {d.cw && <p className="mt-2">CW<br/>{d.hours}</p>}
        <p className="mt-2">{d.hw?"Homework":"HW rest"}</p>
      </div>)}</div>}
  </>;
}
function path(w:Work){return root+"/courses/"+w.course+"/worksheets/"+w.id;}
export function completed(work:Work[]){
  return work.filter(w=>w.submitted_at).sort((a,b)=>Date.parse(b.submitted_at!)-Date.parse(a.submitted_at!));
}
export function WorkList({portal,rows}:{portal:Portal;rows:Work[]}){
  return !rows.length ? <p className="text-slate-600">No worksheets in this group yet.</p> :
    <ul className="divide-y divide-slate-200">{rows.map(w=>{
      const result=w.items?.length && w.submitted_at ? calculateAssessmentResult(w.items,w.pass_threshold) : null;
      const due=dueLabel(w.due_at,w.submitted_at,portal.now,portal.schedule.zone);
      return <li key={w.id} className="space-y-1 py-3 text-sm">
        <p className="text-slate-600">{w.course_name} · {w.kind||"Worksheet"}</p>
        <Link className={link} href={path(w)}>{w.title} →</Link>
        <p className={due==="Overdue"?"text-red-800":"text-slate-700"}>{!w.started_at && w.unavailable ? w.unavailable : !w.started_at && w.opens_at && Date.parse(w.opens_at)>Date.parse(portal.now) ?
          "Unavailable until "+dateTime(w.opens_at,portal.schedule.zone) : w.submitted_at ?
          "Submitted · "+dateTime(w.submitted_at,portal.schedule.zone) :
          (w.started_at?"In progress":"Pending")+" · "+due+(w.due_at?" · "+dateTime(w.due_at,portal.schedule.zone):"")}</p>
        {result && <strong className="block text-blue-900">{result.status==="pending"?
          "Provisional · "+result.pending+" awaiting academy review":
          result.earned+" / "+result.possible+" · "+result.percentage+"% · "+(result.passed?"Pass":"Fail")}</strong>}
      </li>;
    })}</ul>;
}
export function Posts({posts,zone,compact=false}:{posts:Post[];zone:string;compact?:boolean}){
  return posts.length ? posts.map(p=><article className="space-y-2 border-t border-slate-200 pt-4" key={p.id} id={"post-"+p.id}>
    <h3 className="font-bold">{p.pinned && <span className="mr-2 rounded bg-amber-100 px-2 py-1 text-xs text-amber-900">Pinned</span>}
    {compact?<Link className={link} href={root+"/announcements#post-"+p.id}>{p.title}</Link>:p.title}</h3>
    <p className="text-sm text-slate-600">{p.course_name||"Academy"} · {p.author && p.author+" · "}{dateTime(p.published_at,zone)}</p>
    {!compact && <><p className="whitespace-pre-wrap">{p.message}</p>{p.link && <a href={p.link} className={link} target="_blank" rel="noreferrer">Open related link ↗</a>}</>}
  </article>):<p>No announcements available.</p>;
}
export function Notices({events,zone}:{events:Notice[];zone:string}){
  return events.length ? events.map(e=><form key={e.key} action={markRead} className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3">
    <input type="hidden" name="event" value={e.key}/>
    <button name="open" className="text-left text-sm hover:underline">
      {!e.read && <span className="mr-2 rounded-full bg-blue-100 px-2 py-1 text-xs font-bold text-blue-900">New</span>}
      <strong>{e.label}</strong><span className="mt-1 block text-slate-600">{dateTime(e.date,zone)}</span>
    </button>
    {!e.read && <button className={link+" text-sm"}>Mark read</button>}
  </form>):<p>You’re up to date. No notifications yet.</p>;
}
export function Courses({rows,work}:{rows:{id:string;title:string;code:string;description:string|null;total:number;learned:number}[];work:Work[]}){
  return rows.length ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{rows.map(c=>{
    const assigned=work.filter(w=>w.course===c.id);
    const done=completed(assigned).length;
    return <article key={c.id} className={panel}>
      <span className="text-xs font-bold uppercase tracking-wider text-orange-800">{c.code} · Enrolled</span>
      <h3 className="text-xl font-extrabold"><Link href={root+"/courses/"+c.id}>{c.title} →</Link></h3>
      {c.description && <p className="text-sm text-slate-600">{c.description}</p>}
      {!!c.total && <p className="text-sm font-semibold text-emerald-800">{c.learned} / {c.total} lessons completed</p>}
      {!!assigned.length && <progress className="w-full accent-emerald-700" aria-label="Worksheets submitted" value={done} max={assigned.length}/>}
      <Link className={link+" block text-sm"} href={root+"/courses/"+c.id+"/worksheets"}>{assigned.length?done+" / "+assigned.length+" worksheets submitted":"View worksheets"}</Link>
    </article>;
  })}</div>:<p className={panel}>No courses assigned yet. Your courses will appear here once the academy assigns and publishes them.</p>;
}
