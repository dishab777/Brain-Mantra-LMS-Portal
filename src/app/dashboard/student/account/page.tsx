import { AppShell } from "@/components/app-shell";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ProfileForm, type StudentDetails } from "./profile-form";

export const instant = false;

export default async function AccountPage() {
  const { user, profile } = await requireUser(["student"]);
  const supabase = await createClient();
  const { data, error } = await supabase.from("student_profiles").select("student_name, guardian_name, phone, age_grade, country, region, city").eq("student_id", user.id).maybeSingle();
  const details: StudentDetails = data ?? { student_name: profile.full_name, guardian_name: "", phone: "", age_grade: "", country: "", region: "", city: "" };
  return <AppShell role="student" name={profile.full_name}><section className="space-y-6"><div><p className="text-xs font-extrabold uppercase tracking-wider text-orange-700">My account</p><h1 className="mt-2 font-[family-name:var(--font-display)] text-3xl font-extrabold">Your profile</h1><p className="mt-2 text-sm text-slate-600">Help your academy keep your contact details up to date.</p></div><div className="rounded-xl border bg-white p-4 text-sm"><span className="font-bold">Sign-in email: </span>{user.email}</div>{error ? <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-700">We couldn’t load your profile. Please try again later.</p> : <ProfileForm details={details} />}</section></AppShell>;
}
