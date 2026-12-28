"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type Resource={file_name:string;storage_path:string};

export function LessonTools({lesson,files,done}:{lesson:string;files:Resource[];done:boolean}){
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [completed,setCompleted]=useState(done);
  const router=useRouter();
  async function run(file?:Resource){
    setError("");
    setBusy(true);
    try{
      const db=createClient();
      if(file){
        const {data,error}=await db.storage.from("lesson-files").download(file.storage_path);
        if(error) throw error;
        const link=document.createElement("a");
        link.href=URL.createObjectURL(data);
        link.download=file.file_name;
        link.click();
        setTimeout(()=>URL.revokeObjectURL(link.href),30000);
      }else{
        const {error}=await db.from("lesson_completions").insert({lesson_id:lesson});
        if(error && error.code!=="23505") throw error;
        const check=await db.from("lesson_completions").select("lesson_id").eq("lesson_id",lesson).single();
        if(!check.data) throw Error();
        setCompleted(true);
        router.refresh();
      }
    }catch{
      setError("Couldn’t "+(file?"download the file":"save completion")+". Check your connection and course access.");
    }finally{setBusy(false);}
  }
  return <div className="mt-6 space-y-3 border-t pt-4">
    {files.map(file=><button key={file.storage_path} className="block font-bold text-blue-800 underline" disabled={busy} onClick={()=>run(file)}>Download {file.file_name}</button>)}
    {completed?<p className="font-bold text-emerald-800">Lesson completed</p>:
      <button className="rounded-xl bg-orange-700 px-4 py-3 font-bold text-white" disabled={busy} onClick={()=>run()}>Mark lesson complete</button>}
    {busy && <p role="status">Please wait…</p>}
    {error && <p role="alert">{error}</p>}
  </div>;
}
