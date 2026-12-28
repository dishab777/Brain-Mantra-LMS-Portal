"use client";

import { useActionState } from "react";
import { startWorksheet } from "./actions";

export function StartButton({ courseId, versionId, started }: { courseId: string; versionId: string; started: boolean }) {
  const [state, action, pending] = useActionState(startWorksheet, { message: "" });
  return <form action={action} className="mt-4"><input type="hidden" name="courseId" value={courseId} /><input type="hidden" name="versionId" value={versionId} /><button disabled={pending} className="rounded-xl bg-orange-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-60">{pending ? "Opening…" : started ? "Resume worksheet" : "Start worksheet"}</button>{state.message && <p role="status" className="mt-3 text-sm text-slate-600">{state.message}</p>}</form>;
}
