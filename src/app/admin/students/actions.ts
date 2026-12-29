"use server";
import {redirect} from "next/navigation";
import {requireUser} from "@/lib/auth";
import {createClient} from "@/lib/supabase/server";
import {revalidatePath} from "next/cache";
export async function assign(form:FormData){
 await requireUser(["admin"]);
 const db=await createClient();
 const {error}=await db.rpc("admin_assign_courses",{target:form.get("student"),expected:form.getAll("previous"),selected:form.getAll("course")});
 revalidatePath("/admin","layout");
 redirect("/admin/students?message="+encodeURIComponent(error?"Could not save. Refresh the assignments and try again.":"Course assignments saved."));
}