import Link from "next/link";
import { courses } from "../data";
import { Security } from "@/app/login/password-forms";
import { AppShell } from "@/components/app-shell";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ProfileForm, type StudentDetails } from "./profile-form";

export const instant = false;

export default async function AccountPage({ searchParams }: { searchParams: Promise<Record<string,string>> }) {
  const query = await searchParams;
  const { user, profile } = await requireUser(["student"]);
  const supabase = await createClient();
  const { data, error } = await supabase.from("student_profiles").select("student_name, guardian_name, phone, age_grade, country, region, city").eq("student_id", user.id).maybeSingle();
  const { data: login } = await supabase.rpc("my_student_login");
  const assigned=await courses();
  const details: StudentDetails = data ?? { student_name: profile.full_name, guardian_name: "", phone: "", age_grade: "", country: "", region: "", city: "" };
  return <AppShell role="student" name={profile.full_name}><section className="space-y-6"><div><p className="text-xs font-extrabold uppercase tracking-wider text-orange-700">My account</p><h1 className="mt-2 font-[family-name:var(--font-display)] text-3xl font-extrabold">Your profile</h1><p className="mt-2 text-sm text-slate-600">Help your academy keep your contact details up to date.</p></div><div className="rounded-xl border bg-white p-4 text-sm"><span className="font-bold">Sign-in email: </span>{user.email}
      <p className="mt-2">Joined {new Date(user.created_at).toLocaleDateString("en-IN",{timeZone:"Asia/Kolkata",dateStyle:"long"})} · Active student</p>
      <h2 className="mt-4 font-bold">Assigned courses</h2>
      {assigned.length?assigned.map(c=><Link key={c.id} className="mt-2 block font-semibold text-orange-800" href={"/dashboard/student/courses/"+c.id}>{c.title} →</Link>):<p>No published courses assigned yet.</p>}
    </div><p className="text-sm text-slate-600">Your username is permanent. Use it with your password or continue with Google. To recover a forgotten password, sign out and choose Forgot password on the login page.</p>{login ? <Security key={String(login.ready)} name={login.username} ready={login.ready} welcome={query.welcome === "1"} reset={query.reset === "1"} /> : <p role="alert">Account security is temporarily unavailable.</p>}{query.changed === "1" && login?.ready && <p role="status">Password saved.</p>}{error ? <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-700">We couldn’t load your profile. Please try again later.</p> : <ProfileForm details={details} />}</section></AppShell>;
}
