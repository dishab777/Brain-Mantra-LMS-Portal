import Link from "next/link";
import Academy from "@/app/dashboard/admin/settings/page";
import {requireUser} from "@/lib/auth";
import {createClient} from "@/lib/supabase/server";
import {setup} from "@/lib/student-password";
import {redirect} from "next/navigation";
async function password(form:FormData){
 "use server";
 await requireUser(["admin"]);
 const input=setup.safeParse(Object.fromEntries(form));
 if(!input.success)redirect("/admin/settings?message=Check+password+and+confirmation");
 const db=await createClient();
 const claims=await db.auth.getClaims();
 if(!claims.data?.claims.amr?.some(a=>typeof a!=="string"&&a.timestamp>Date.now()/1000-900))redirect("/admin/settings?message=Sign+in+again+before+changing+your+password");
 const result=await db.auth.updateUser({password:input.data.password});
 if(result.error)redirect("/admin/settings?message=Password+change+failed");
 await db.auth.signOut({scope:"others"});
 redirect("/admin/settings?message=Password+changed");
}
export default async function Settings(props:Parameters<typeof Academy>[0]){
 const {user}=await requireUser(["admin"]);
 return <div className="space-y-6"><Academy {...props}/><section className="rounded-xl border bg-white p-5"><Link href="/admin/teachers" className="inline-block rounded-lg border bg-white p-3 font-semibold text-orange-800">Manage teachers</Link><h2 className="font-bold">Administrator account</h2><p>{user.email}</p>
 <form action={password} className="mt-3 grid gap-3"><input name="password" required minLength={15} type="password" autoComplete="new-password" placeholder="New password (15+ characters)"/><input name="confirmation" required type="password" placeholder="Confirm password" autoComplete="new-password"/><button>Change password</button></form></section></div>;
}