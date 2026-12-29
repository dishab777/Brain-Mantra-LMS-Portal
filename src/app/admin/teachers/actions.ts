
"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

function result(message: string, course = ""): never {
  redirect("/admin/teachers?" + new URLSearchParams({message,course}));
}

export async function createTeacher(form: FormData) {
  const {user}=await requireUser(["admin"]);
  const course=z.uuid().safeParse(form.get("course")).data??"";
  const parsed=z.object({
    email:z.email().max(254).transform(s=>s.toLowerCase()),
    name:z.string().trim().min(2).max(120),
  }).safeParse(Object.fromEntries(form));
  if(!parsed.success) result("invalid",course);
  const staff=createAdminClient();
  const {data,error}=await staff.auth.admin.createUser({
    email:parsed.data.email,
    user_metadata:{full_name:parsed.data.name},
    app_metadata:{brainmantra_provision:"teacher"},
  });
  if(error||!data.user) result("failed",course);

  // Auth may persist the trusted app metadata after its user-insert trigger has run.
  // Promote only the fresh identity returned by this successful create call.
  const db=await createClient();
  const provisioned=await db.from("profiles").update({role:"teacher"})
    .eq("id",data.user.id).in("role",["student","teacher"]).select("id").maybeSingle();
  if(provisioned.error||!provisioned.data){
    const cleanup=await staff.auth.admin.deleteUser(data.user.id);
    result(cleanup.error?"review":"failed",course);
  }
  await db.from("audit_events").insert({actor_id:user.id,action:"teacher.created",entity_type:"profile",entity_id:data.user.id});
  result("created",course);
}

export async function saveTeacher(form: FormData) {
  await requireUser(["admin"]);
  const entered=z.object({
    target:z.uuid(),course:z.uuid().or(z.literal("")), operation:z.enum(["assign","remove","activate","deactivate"]),
  }).safeParse(Object.fromEntries(form));
  if(!entered.success) result("invalid");
  const {target,course,operation}=entered.data;
  const db=await createClient();
  if(operation==="assign"||operation==="remove"){
    if(!course) result("invalid");
    const {error}=await db.rpc("admin_set_teacher_assignment",{
      target_teacher:target,target_course:course,assigned:operation==="assign",
    });
    result(error?"failed":"saved",course);
  }
  const {data,error}=await db.from("profiles").update({is_active:operation==="activate"})
    .eq("id",target).eq("role","teacher").select("id").maybeSingle();
  result(error||!data?"failed":"saved",course);
}
