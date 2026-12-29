import {redirect} from "next/navigation";
import {requireUser} from "@/lib/auth";
export const instant=false;
export default async function Page(){const {profile}=await requireUser();redirect(profile.role==="admin"?"/admin":"/dashboard/student");}
