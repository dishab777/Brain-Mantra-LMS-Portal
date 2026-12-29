import {AppShell} from "@/components/app-shell";
import {requireUser} from "@/lib/auth";
export const instant=false;
export default async function Layout({children}:{children:React.ReactNode}){
 const {profile}=await requireUser(["admin"]);
 return <AppShell role="admin" name={profile.full_name}>{children}</AppShell>;
}