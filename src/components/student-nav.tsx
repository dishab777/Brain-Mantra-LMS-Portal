"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, CalendarDays, ClipboardCheck, LayoutDashboard, Megaphone, User, Award } from "lucide-react";

const pages=[
  ["","Dashboard",LayoutDashboard],["schedule","Schedule",CalendarDays],
  ["attendance","Attendance",ClipboardCheck],["results","Results",Award],
  ["announcements","Announcements",Megaphone],["notifications","Notifications",Bell],
  ["account","My account",User]
] as const;
export function StudentNav(){
  const path=usePathname();
  const root="/dashboard/student";
  const area=path.split("/")[3];
  return <nav aria-label="Student" className="flex flex-wrap gap-1 lg:flex-col">
    {pages.map(([slug,label,Icon])=>{
      const active=slug===(area||"");
      return <Link key={slug} href={root+(slug?"/"+slug:"")} aria-current={active?"page":undefined}
        className={"inline-flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-bold hover:bg-orange-50 "+(active?"bg-orange-100 text-orange-900":"text-slate-700")}>
        <Icon size={16}/>{label}</Link>;
    })}
  </nav>;
}

export function Crumbs(){
  const path=usePathname();
  const root="/dashboard/student";
  const [, , ,area,course,section,item]=path.split("/");
  if(!area) return null;
  return <nav aria-label="Breadcrumb" className="mb-4 flex flex-wrap gap-2 text-sm font-semibold text-slate-600">
    <Link className="text-orange-800" href={root}>Dashboard</Link> /
    {course && section && <><Link className="text-orange-800" href={root+"/courses/"+course}>Course</Link> /</>}
    {item && section==="worksheets" && <><Link className="text-orange-800" href={root+"/courses/"+course+"/worksheets"}>Worksheets</Link> /</>}
    {pages.find(([slug])=>slug===area)?.[1] || (section==="lessons"?"Lesson":item?"Worksheet":section?"Worksheets":"Course")}
  </nav>;
}
