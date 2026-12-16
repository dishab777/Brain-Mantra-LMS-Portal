import Link from "next/link";

export default function AuthErrorPage() {
  return <main className="grid min-h-screen place-items-center bg-slate-50 p-6"><section className="max-w-md rounded-2xl border bg-white p-8 text-center shadow-sm"><p className="text-3xl">🔐</p><h1 className="mt-4 font-[family-name:var(--font-display)] text-2xl font-extrabold">That sign-in link is no longer valid</h1><p className="mt-3 leading-7 text-slate-600">For your security, email links can only be used once and expire after a short time. Request a new one to continue.</p><Link href="/login" className="mt-6 inline-block rounded-xl bg-[#ff714b] px-5 py-3 font-bold text-white">Request a new sign-in link</Link></section></main>;
}
