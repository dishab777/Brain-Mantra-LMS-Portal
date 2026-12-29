"use client";
import { useActionState } from "react";

export type Session={student_id:string;course_id:string;name:string|null;email:string;course_title:string;
 class_start:string|null;class_end:string|null;status:string|null;existing_count:number};
type Result={message:string;ok:boolean};

export function AttendanceForm({date,rows,action}:{date:string;rows:Session[];action:(previous:Result,form:FormData)=>Promise<Result>}){
  const [result,submit,pending]=useActionState(action,{message:"",ok:false});
  if(!rows.length)return <p className="rounded-xl border bg-white p-5">No scheduled sessions for this date.</p>;
  return <form action={submit} className="space-y-3" onSubmit={event=>{
    const data=new FormData(event.currentTarget);
    const overwrite=rows.some((r,i)=>(r.status==="present"||r.status==="absent") && data.has("status-"+i) && data.get("status-"+i)!==r.status);
    if(overwrite && !window.confirm("Save changes to previously marked attendance?"))event.preventDefault();
  }}>
    <input type="hidden" name="date" value={date}/>
    {rows.map((row,i)=>{
      const canMark=row.existing_count<2 && (!row.status||["scheduled","present","absent"].includes(row.status));
      return <fieldset key={row.student_id+row.course_id} disabled={!canMark||pending} className="rounded-xl border bg-white p-4">
        <legend className="px-2 font-bold">{row.name||row.email} · {row.course_title}</legend>
        <p className="mb-2 text-sm text-slate-600">{row.class_start && row.class_end ? row.class_start.slice(0,5)+"–"+row.class_end.slice(0,5)+" IST" : "Class hours not set"}</p>
        {canMark ? <div className="flex flex-wrap gap-4">
          <input type="hidden" name={"session-"+i} value={JSON.stringify({student:row.student_id,course:row.course_id,previous:row.status})}/>
          {["present","absent"].map(status=><label key={status} className="flex items-center gap-2 capitalize">
            <input type="radio" name={"status-"+i} value={status} defaultChecked={row.status===status}/>{status}
          </label>)}
          {(!row.status||row.status==="scheduled") && <label className="flex items-center gap-2"><input type="radio" name={"status-"+i} value="" defaultChecked/>Unmarked</label>}
        </div> : <p>{row.existing_count>1 ? "Multiple historical sessions. Review attendance history." : row.status}</p>}
      </fieldset>;
    })}
    <button disabled={pending} className="rounded-lg bg-orange-700 px-4 py-2 font-bold text-white">{pending?"Saving…":"Save attendance"}</button>
    {result.message && <p role={result.ok?"status":"alert"}>{result.message}</p>}
  </form>;
}
