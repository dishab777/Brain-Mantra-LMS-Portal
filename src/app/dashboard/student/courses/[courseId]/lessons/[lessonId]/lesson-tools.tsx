"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export function LessonTools({lesson,done}:{lesson:string;done:boolean}){
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [completed,setCompleted]=useState(done);
  const router=useRouter();
  async function run(){
    setError("");
    setBusy(true);
    try{
      const db=createClient();
        const {error}=await db.from("lesson_completions").insert({lesson_id:lesson});
        if(error && error.code!=="23505") throw error;
        const check=await db.from("lesson_completions").select("lesson_id").eq("lesson_id",lesson).single();
        if(!check.data) throw Error();
        setCompleted(true);
        router.refresh();
    }catch{
      setError("Could not save completion. Check your connection and course access.");
    }finally{setBusy(false);}
  }
  return <div className="mt-6 space-y-3 border-t pt-4">
    {completed?<p className="font-bold text-emerald-800">Lesson completed</p>:
      <button className="rounded-xl bg-orange-700 px-4 py-3 font-bold text-white" disabled={busy} onClick={()=>run()}>Mark lesson complete</button>}
    {busy && <p role="status">Please wait…</p>}
    {error && <p role="alert">{error}</p>}
  </div>;
}
