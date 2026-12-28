"use server";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

export async function markRead(form:FormData) {
  await requireUser(["student"]);
  const target=form.get("event");
  if(typeof target!=="string" || target.length>180) throw Error("Invalid event");
  const db=await createClient();
  const {data,error}=await db.rpc("read_student_events",{target});
  if(error) throw Error("Unable to mark as read");
  revalidatePath("/dashboard/student","layout");
  redirect("/dashboard/student"+(data && form.has("open") ? data : "/notifications"));
}
