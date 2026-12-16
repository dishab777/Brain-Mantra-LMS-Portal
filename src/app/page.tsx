import Link from "next/link";
import { ArrowRight, BookOpen, ChartNoAxesCombined, ShieldCheck, Sparkles } from "lucide-react";

const highlights = [
  { icon: BookOpen, title: "Purposeful learning", body: "Lessons, practice, and feedback in one calm, focused space." },
  { icon: ChartNoAxesCombined, title: "Visible progress", body: "Every learner can see the next small step and celebrate growth." },
  { icon: ShieldCheck, title: "Built for trust", body: "Role-based access keeps academic information private and secure." },
];

export default function Home() {
  return (
    <main className="min-h-screen overflow-hidden bg-[#f8fafc] text-slate-900">
      <div className="mx-auto max-w-7xl px-6 py-6 lg:px-8">
        <nav className="flex items-center justify-between" aria-label="Main navigation">
          <Link href="/" className="flex items-center gap-3 font-bold tracking-tight"><span className="grid size-10 place-items-center rounded-xl bg-[#ff714b] text-xl text-white">B</span><span>BrainMantra <span className="font-medium text-slate-500">LMS</span></span></Link>
          <Link href="/login" className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-slate-700">Sign in</Link>
        </nav>
        <section className="relative grid gap-12 py-20 lg:grid-cols-[1.1fr_.9fr] lg:items-center lg:py-28">
          <div className="absolute -left-24 top-8 -z-0 size-72 rounded-full bg-orange-100 blur-3xl" />
          <div className="relative z-10"><p className="mb-5 inline-flex items-center gap-2 rounded-full bg-orange-100 px-4 py-2 text-sm font-bold text-orange-700"><Sparkles size={16} /> Learn with confidence</p><h1 className="max-w-3xl font-[family-name:var(--font-display)] text-5xl font-extrabold leading-[1.04] tracking-tight text-slate-900 sm:text-6xl">A brighter place to <span className="text-[#ff714b]">learn, practise,</span> and grow.</h1><p className="mt-6 max-w-xl text-lg leading-8 text-slate-600">BrainMantra brings lessons, weekly coursework, homework, and achievements together for young abacus learners and the people who guide them.</p><div className="mt-9 flex flex-wrap gap-4"><Link href="/login" className="inline-flex items-center gap-2 rounded-xl bg-[#ff714b] px-6 py-3.5 font-bold text-white shadow-lg shadow-orange-200 transition hover:bg-[#e85f3c]">Enter your learning space <ArrowRight size={18} /></Link><a href="#how-it-works" className="rounded-xl border border-slate-200 bg-white px-6 py-3.5 font-bold text-slate-700 transition hover:border-slate-300">How it works</a></div></div>
          <div className="relative z-10 rounded-[2rem] bg-slate-900 p-5 shadow-2xl shadow-slate-300"><div className="rounded-[1.45rem] bg-[#fffaf3] p-6 sm:p-8"><div className="flex items-center justify-between"><div><p className="text-sm font-bold text-slate-500">Today&apos;s focus</p><h2 className="mt-1 font-[family-name:var(--font-display)] text-2xl font-extrabold">Level 3 · Week 8</h2></div><span className="grid size-12 place-items-center rounded-2xl bg-orange-100 text-2xl">🧮</span></div><div className="mt-8 rounded-2xl bg-white p-5 shadow-sm"><div className="flex justify-between text-sm font-bold"><span>Course progress</span><span className="text-[#ff714b]">68%</span></div><div className="mt-3 h-3 overflow-hidden rounded-full bg-slate-100"><div className="h-full w-[68%] rounded-full bg-[#ff714b]" /></div><p className="mt-4 text-sm text-slate-500">You&apos;re doing wonderfully. One practice set is ready.</p></div><div className="mt-4 flex items-center gap-4 rounded-2xl bg-[#dff4ec] p-4"><span className="grid size-10 place-items-center rounded-xl bg-white">✓</span><div><p className="font-bold">Homework ready</p><p className="text-sm text-slate-600">Complete before Friday</p></div></div></div></div>
        </section>
        <section id="how-it-works" className="grid gap-5 pb-16 md:grid-cols-3">{highlights.map(({ icon: Icon, title, body }) => <article key={title} className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm"><span className="mb-5 grid size-11 place-items-center rounded-xl bg-sky-50 text-sky-700"><Icon size={21} /></span><h2 className="font-[family-name:var(--font-display)] text-xl font-extrabold">{title}</h2><p className="mt-2 leading-7 text-slate-600">{body}</p></article>)}</section>
      </div>
    </main>
  );
}
