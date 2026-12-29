"use client";

import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";

export function AssignmentForm({action,children}:{action:(form:FormData)=>Promise<void>;children:ReactNode}){
  return <form action={action} className="space-y-3 pt-3" onSubmit={event=>{
    const values=new FormData(event.currentTarget);
    const selected=new Set(values.getAll("course"));
    if(values.getAll("previous").some(id=>!selected.has(id)) &&
      !window.confirm("Remove the unchecked course assignments? Academic history will be kept.")) {
      event.preventDefault();
    }
  }}>{children}</form>;
}

export function SaveAssignments(){
  const {pending}=useFormStatus();
  return <button disabled={pending} className="rounded-lg bg-orange-700 px-4 py-2 font-semibold text-white">
    {pending?"Saving assignments…":"Save assignments"}
  </button>;
}
