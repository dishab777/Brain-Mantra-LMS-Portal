import {redirect} from "next/navigation";
import {requireUser,roleHome} from "@/lib/auth";
export const instant=false;
export default async function Page(){const {profile}=await requireUser();redirect(roleHome[profile.role]);}
