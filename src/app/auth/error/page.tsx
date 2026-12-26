import { signOut } from "@/app/auth/sign-out/actions";

export default function AuthErrorPage() {
  return <main className="grid min-h-screen place-items-center bg-slate-50 p-6"><section className="max-w-md rounded-2xl border bg-white p-8 text-center shadow-sm"><p className="text-3xl">🔐</p><h1 className="mt-4 font-[family-name:var(--font-display)] text-2xl font-extrabold">Unable to access your account</h1><p className="mt-3 leading-7 text-slate-600">Your sign-in link may have expired or already been used, or your account may not be available. Sign out and request a new link, or contact your academy for help.</p><form action={signOut}><button className="mt-6 rounded-xl bg-[#ff714b] px-5 py-3 font-bold text-white">Return to sign in</button></form></section></main>;
}
