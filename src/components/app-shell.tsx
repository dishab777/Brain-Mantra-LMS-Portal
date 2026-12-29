import { StudentNav, Crumbs } from "./student-nav";
import Link from "next/link";
import { BookOpen, LayoutDashboard, LogOut, Settings, Users } from "lucide-react";
import type { UserRole } from "@/lib/auth";
import { signOut } from "@/app/auth/sign-out/actions";

const links: Record<UserRole, { href: string; label: string; icon: typeof LayoutDashboard }[]> = {
  admin: [{ href: "/admin", label: "Dashboard", icon: LayoutDashboard }, { href: "/admin/students", label: "Students", icon: Users }, { href: "/admin/courses", label: "All Courses", icon: BookOpen }, { href: "/admin/attendance", label: "Attendance", icon: Users }, { href: "/admin/announcements", label: "Announcements", icon: LayoutDashboard }, { href: "/admin/settings", label: "Account / Settings", icon: Settings }],
  teacher: [
    { href: "/teacher", label: "Dashboard", icon: LayoutDashboard },
    { href: "/teacher/courses", label: "My Courses", icon: BookOpen },
    { href: "/teacher/students", label: "Students", icon: Users },
    { href: "/teacher/worksheets", label: "Worksheets", icon: BookOpen },
    { href: "/teacher/evaluations", label: "Evaluations", icon: LayoutDashboard },
    { href: "/teacher/announcements", label: "Announcements", icon: LayoutDashboard },
    { href: "/teacher/account", label: "Account / Settings", icon: Settings },
  ],
  student: [],
};

export function AppShell({ role, name, children }: { role: UserRole; name: string; children: React.ReactNode }) {
  return <main className="min-h-screen bg-slate-50"><header className="border-b border-slate-200 bg-white"><div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-3"><Link href="/dashboard" className="flex items-center gap-2 font-extrabold"><span className="grid size-8 place-items-center rounded-lg bg-[#ff714b] text-white">B</span> BrainMantra</Link><div className="flex items-center gap-3"><span className="hidden text-sm font-bold text-slate-600 sm:block">{name || (role === "admin" ? "Administrator" : role === "teacher" ? "Teacher" : "Student")}</span><form action={signOut}><button aria-label="Sign out" title="Sign out" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><LogOut size={18} /></button></form></div></div></header><div className="mx-auto grid max-w-7xl gap-8 px-5 py-7 lg:grid-cols-[210px_minmax(0,1fr)]">{role==="student"?<StudentNav/>:<nav className="flex gap-2 overflow-x-auto lg:flex-col">{links[role].map(({ href, label, icon: Icon }) => <Link key={href} href={href} className="inline-flex items-center gap-2 whitespace-nowrap rounded-xl px-3 py-2.5 text-sm font-bold text-slate-600 hover:bg-orange-50 hover:text-orange-700"><Icon size={17} />{label}</Link>)}</nav>}<div className="min-w-0 [overflow-wrap:anywhere]">{role==="student" && <Crumbs/>}{children}</div></div></main>;
}
