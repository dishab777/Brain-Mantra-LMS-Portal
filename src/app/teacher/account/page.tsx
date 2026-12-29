
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { setup } from "@/lib/student-password";

async function saveName(form: FormData) {
  "use server";
  await requireUser(["teacher"]);
  const name=z.string().trim().min(2).max(120).safeParse(form.get("name"));
  if(!name.success)redirect("/teacher/account?message=invalid");
  const {error}=await (await createClient()).rpc("update_teacher_name",{display_name:name.data});
  redirect("/teacher/account?message="+(error?"invalid":"saved"));
}

async function savePassword(form: FormData) {
  "use server";
  await requireUser(["teacher"]);
  const input=setup.safeParse({password:form.get("password"),confirmation:form.get("confirmation")});
  if(!input.success)redirect("/teacher/account?message=invalid");
  const db=await createClient();
  const {data}=await db.auth.getClaims();
  const fresh=data?.claims.amr?.some(method=>typeof method!=="string" &&
    ["oauth","otp","recovery","password"].includes(method.method) && method.timestamp>Date.now()/1000-900);
  if(!fresh)redirect("/teacher/account?message=fresh");
  const {error}=await db.auth.updateUser({password:input.data.password});
  if(error)redirect("/teacher/account?message=invalid");
  const revoked=await db.auth.signOut({scope:"others"});
  redirect("/teacher/account?message="+(revoked.error?"sessions":"password"));
}

const notices:Record<string,string>={
  invalid:"Check the entered values. Passwords must match and meet the length requirements.",
  saved:"Display name saved.", fresh:"Sign out and sign in again before changing your password.",
  password:"Password saved.", sessions:"Password saved. Sign out to end this session.",
};

export default async function Account({searchParams}:{searchParams:Promise<{message?:string}>}) {
  const {user,profile}=await requireUser(["teacher"]);
  const query=await searchParams;
  return <section className="space-y-5 [&_input]:rounded-lg [&_input]:border [&_input]:p-2 [&_button]:rounded-lg [&_button]:bg-orange-700 [&_button]:p-2 [&_button]:font-semibold [&_button]:text-white">
    <h1 className="text-3xl font-bold">Teacher account</h1>
    <p>{user.email} · Active</p>
    {query.message && <p role="status">{notices[query.message]}</p>}
    <form className="grid max-w-lg gap-3 rounded-xl border bg-white p-4" action={saveName}>
      <label className="grid gap-1">Display name<input name="name" defaultValue={profile.full_name} required maxLength={120}/></label>
      <button>Save name</button>
    </form>
    <form className="grid max-w-lg gap-3 rounded-xl border bg-white p-4" action={savePassword}>
      <h2 className="font-bold">Set or update password</h2>
      <label className="grid gap-1">New password<input name="password" type="password" autoComplete="new-password" minLength={12} required/></label>
      <label className="grid gap-1">Confirm new password<input name="confirmation" type="password" autoComplete="new-password" minLength={12} required/></label>
      <button>Save password</button>
    </form>
  </section>;
}
