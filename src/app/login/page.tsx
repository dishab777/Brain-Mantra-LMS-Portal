import Link from "next/link";
import { LogIn } from "lucide-react";
import { LoginForm } from "./login-form";
import { googleSignInAvailable } from "@/lib/supabase/auth-settings";

export const instant = false;
export default async function LoginPage() {
  const googleEnabled = await googleSignInAvailable();
  return <main className="grid min-h-screen bg-[#f8fafc] lg:grid-cols-2"><section className="hidden bg-slate-900 p-12 text-white lg:flex lg:flex-col lg:justify-between"><Link href="/" className="flex items-center gap-3 font-bold"><span className="grid size-10 place-items-center rounded-xl bg-[#ff714b] text-xl">B</span> BrainMantra LMS</Link><div><p className="text-sm font-bold uppercase tracking-[.2em] text-orange-300">Welcome back</p><h1 className="mt-5 max-w-lg font-[family-name:var(--font-display)] text-5xl font-extrabold leading-tight">Every small calculation is a big step forward.</h1></div><p className="text-sm text-slate-400">A learning space for students, teachers, and academy teams.</p></section><section className="flex items-center justify-center px-6 py-12"><div className="w-full max-w-md"><Link href="/" className="mb-14 flex items-center gap-3 font-bold lg:hidden"><span className="grid size-10 place-items-center rounded-xl bg-[#ff714b] text-xl text-white">B</span> BrainMantra LMS</Link><span className="grid size-12 place-items-center rounded-2xl bg-orange-100 text-[#ff714b]"><LogIn /></span><h1 className="mt-6 font-[family-name:var(--font-display)] text-3xl font-extrabold">Welcome to BrainMantra</h1><p className="mt-2 text-slate-600">Sign in or create a student account to continue.</p><LoginForm googleEnabled={googleEnabled} /></div></section></main>;
}
