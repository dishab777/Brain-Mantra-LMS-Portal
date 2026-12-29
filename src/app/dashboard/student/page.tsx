import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/app-shell";
import { attendance,courses,currentWork,getPortal } from "./data";
import { Panel,Week,Timeline,Courses,WorkList,Posts,Notices,completed,root } from "./panels";

export const instant=false;

export default async function StudentDashboard(){
  const {user,profile}=await requireUser(["student"]);
  const db=await createClient();
  const [portal,rows,list,details]=await Promise.all([getPortal(),attendance(),courses(),
    db.from("student_profiles").select("student_name").eq("student_id",user.id).maybeSingle()]);
  const work=currentWork(portal).filter(w=>!w.submitted_at);
  const unread=portal.events.filter(e=>!e.read).length;
  const name=details.data?.student_name||profile.full_name;
  return <AppShell role="student" name={name}><section className="space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-orange-200 bg-orange-50 p-6">
      <div><p className="text-xs font-bold uppercase tracking-widest text-orange-800">Student learning space</p>
        <h1 className="mt-2 text-3xl font-extrabold">Welcome, {name||"Student"}!</h1></div>
      <Link className="rounded-xl border border-orange-200 bg-white px-4 py-3 font-bold text-orange-800" href={root+"/account"}>{details.data?"My account":"Complete your profile"} →</Link>
    </div>
    <div className="grid gap-4 md:grid-cols-2">
      <Panel title="Coming up" to="/schedule"><Week portal={portal} compact/></Panel>
      <Panel title="Attendance · All time" to="/attendance"><Timeline rows={rows}/></Panel>
    </div>
    <h2 className="text-2xl font-extrabold">Your enrolled courses</h2>
    <Courses rows={list} work={portal.work}/>
    <div className="grid gap-4 md:grid-cols-2">
      <Panel title={"Pending ("+work.filter(w=>!w.started_at).length+")"} to="/schedule"><WorkList rows={work.filter(w=>!w.started_at).slice(0,3)} portal={portal}/></Panel>
      <Panel title="In progress" to="/schedule"><WorkList rows={work.filter(w=>w.started_at).slice(0,3)} portal={portal}/></Panel>
      <Panel title="Recent submissions & results" to="/results"><WorkList rows={completed(portal.work).slice(0,3)} portal={portal}/></Panel>
      <Panel title={"Notifications · "+unread+" unread"} to="/notifications"><Notices events={portal.events.slice(0,3)} zone={portal.schedule.zone}/></Panel>
      <Panel title="Announcements" to="/announcements"><Posts posts={portal.posts.slice(0,3)} zone={portal.schedule.zone} compact/></Panel>
    </div>
  </section></AppShell>;
}
