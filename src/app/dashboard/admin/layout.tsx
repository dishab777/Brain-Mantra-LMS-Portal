import Link from "next/link";
import { requireUser } from "@/lib/auth";

export const instant = false;

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireUser(["admin"]);
  return <main className="min-h-screen bg-slate-50"><header className="border-b bg-white"><div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4"><Link href="/dashboard" className="font-extrabold">BrainMantra <span className="text-[#ff714b]">Admin</span></Link><Link href="/dashboard" className="text-sm font-bold text-slate-600">Dashboard</Link></div></header><div className="mx-auto grid max-w-7xl gap-8 px-6 py-8 lg:grid-cols-[190px_1fr]"><nav className="flex gap-2 overflow-x-auto lg:flex-col"><Link className="rounded-xl px-4 py-2 text-sm font-bold hover:bg-orange-50" href="/dashboard/admin">Overview</Link><Link className="rounded-xl px-4 py-2 text-sm font-bold hover:bg-orange-50" href="/dashboard/admin/users">People</Link><Link className="rounded-xl px-4 py-2 text-sm font-bold hover:bg-orange-50" href="/dashboard/admin/courses">Courses</Link></nav>{children}</div></main>;
}
