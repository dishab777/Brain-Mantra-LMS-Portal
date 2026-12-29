"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const session=z.object({student:z.uuid(),course:z.uuid(),previous:z.enum(["scheduled","present","absent"]).nullable()});
export async function markAttendance(_: {message:string;ok:boolean},form:FormData){
  await requireUser(["admin"]);
  const date=z.iso.date().safeParse(form.get("date"));
  const marks=[];
  try {
    for (const [key,value] of form) {
      if(!/^status-\d+$/.test(key)||value==="") continue;
      const previous=session.parse(JSON.parse(String(form.get(key.replace("status-","session-")))));
      const status=z.enum(["present","absent"]).parse(value);
      if(status!==previous.previous)marks.push({...previous,status});
    }
  } catch { return {ok:false,message:"Invalid attendance selection."}; }
  if(!date.success||marks.length>250)return {ok:false,message:"Choose a valid date and mark at most 250 sessions at once."};
  if(!marks.length)return {ok:true,message:"No attendance changes to save."};
  const db=await createClient();
  const {data,error}=await db.rpc("admin_mark_attendance",{session_date:date.data,marks});
  if(error)return {ok:false,message:"Could not save attendance. Reload the sessions and check their current status."};
  revalidatePath("/admin/attendance");
  revalidatePath("/dashboard/student/attendance");
  return {ok:true,message:data+" attendance records saved."};
}
