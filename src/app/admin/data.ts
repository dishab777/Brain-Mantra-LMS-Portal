import {requireUser} from "@/lib/auth";
import {createClient} from "@/lib/supabase/server";
export type Student={id:string;name:string;email:string;username:string;active:boolean;assigned:string[];submitted:number};
export async function consoleData(){
 await requireUser(["admin"]);
 const db=await createClient();
 const [students,courses]=await Promise.all([db.rpc("admin_students"),db.from("courses").select("id,title,status,code,description").order("title")]);
 if(students.error||courses.error)throw Error("Could not load the academy directory");
 return {students:students.data as Student[],courses:courses.data,db};
}