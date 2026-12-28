"use client";
import Link from "next/link";
export default function StudentError(){
  return <main role="alert" className="mx-auto my-16 max-w-md space-y-4 rounded-2xl border p-6">
    <h1 className="text-xl font-bold">This page couldn’t load</h1>
    <p>Check your connection and course access, then try again.</p>
    <button onClick={()=>location.reload()} className="mr-5 font-bold text-orange-800">Try again</button>
    <Link href="/dashboard/student">Dashboard</Link>
  </main>;
}
