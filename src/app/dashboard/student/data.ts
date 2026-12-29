import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { weekly, type Pattern } from "@/lib/student-week";
import type { ScoreItem } from "@/lib/assessment/scoring";

export type Work = {
  id:string; course:string; course_name:string; title:string; kind:string|null;
  unavailable?:string|null; instructions:string|null; opens_at:string|null; started_at:string|null; submitted_at:string|null; due_at:string|null;
  pass_threshold:number; items:ScoreItem[]|null;
};
export type Post = {
  id:string; title:string; message:string; author:string; course_name:string|null;
  link:string|null; published_at:string; pinned:boolean;
};
export type Notice = {key:string; label:string; date:string; read:boolean};
export type CoursePattern = Pattern & {course:string; title:string};
export type Portal = {now:string; work:Work[]; posts:Post[]; events:Notice[]; schedule:Pattern; course_schedules?:CoursePattern[]};
export function currentWork(portal: Portal) {
  const todayByCourse = new Map(portal.course_schedules?.map(schedule =>
    [schedule.course, weekly(schedule, portal.now)[0]]));
  return portal.work.filter(work => {
    if (work.started_at) return true;
    const today = todayByCourse.get(work.course);
    if (!today) return true;
    if (work.kind === "CW") return today.cw;
    if (work.kind === "HW") return today.hw;
    return true;
  });
}
export type RecordRow = {id:string; course_id:string; starts_at:string; class_label:string|null; status:string};

export const getPortal = cache(async ():Promise<Portal>=>{
  const db=await createClient();
  const {data,error}=await db.rpc("student_portal");
  if(error || !data?.schedule) throw Error("Learning overview unavailable");
  return data;
});

export async function attendance(){
  const db=await createClient();
  const rows:RecordRow[]=[];
  for(;;){
    const {data,error}=await db.from("attendance").select("id, course_id, starts_at, class_label, status")
      .order("starts_at",{ascending:false}).order("id").range(rows.length,rows.length+499);
    if(error) throw Error("Attendance unavailable");
    rows.push(...data);
    if(data.length<500) return rows;
  }
}

export async function courses(){
  const db=await createClient();
  const {data,error}=await db.from("courses").select("id,title,code,description,modules(lessons(id,lesson_completions(lesson_id)))").eq("status","published").order("title");
  if(error) throw Error("Courses unavailable");
  return data.map(row=>({
    ...row, total:row.modules.flatMap(m=>m.lessons).length,
    learned:row.modules.flatMap(m=>m.lessons).filter(lesson=>lesson.lesson_completions.length>0).length,
  }));
}
