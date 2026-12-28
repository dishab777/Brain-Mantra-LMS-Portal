"use client";

import { useEffect, useRef, useState } from "react";
import { AnswerSaveQueue } from "@/lib/assessment/save-queue";
import { createClient } from "@/lib/supabase/client";

type Answer = string | string[] | boolean;
type Question = {
  id: string; type: string; prompt: string; options: string[];
  answer: Answer | null; revision: number;
};
type Sheet = {
  instructions: string | null;
  sections: { id: string; title: string; locked: boolean; questions: Question[] }[];
};

function Field({ q, number, locked, change }: {
  q: Question; number: number; locked: boolean; change: (answer: Answer) => void;
}) {
  const [value, setValue] = useState<Answer>(q.answer ?? "");
  function edit(next: Answer) {
    setValue(next);
    change(next);
  }
  const selected = Array.isArray(value) ? value : [];
  const choices = q.type === "true_false" ? ["True", "False"] : q.options;
  const multi = q.type === "multiple_select";
  const input = {
    className: "w-full rounded-xl border border-slate-300 p-3 focus:ring-2 focus:ring-orange-200",
    "aria-label": q.prompt, value: String(value), maxLength: 3500,
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => edit(event.target.value),
  };
  return <fieldset disabled={locked} className="space-y-2">
    <legend className="mb-2 whitespace-pre-wrap font-semibold">{number}. {q.prompt}</legend>
    {q.type === "matching" && <p>{choices.join(" · ")}</p>}
    {q.type === "image_based" && choices[0]?.startsWith("https://") &&
      <a className="text-orange-700 underline" href={choices[0]} target="_blank" rel="noreferrer">View image</a>}
    {["multiple_choice","multiple_select","true_false"].includes(q.type) ?
      choices.map(option => {
        const item = q.type === "true_false" ? option === "True" : option;
        return <label key={option} className="flex gap-3 rounded-lg border p-3">
          <input type={multi ? "checkbox" : "radio"} checked={multi ? selected.includes(option) : value === item}
            onChange={e => edit(multi ? (e.target.checked ? [...selected, option] : selected.filter(x => x !== option)) : item)} />
          {option}
        </label>;
      }) : ["long_answer","matching"].includes(q.type) ? <textarea {...input} rows={4} /> :
      <input {...input} inputMode={q.type === "numerical" ? "decimal" : "text"} />}
  </fieldset>;
}

export function Answers({ attempt, sheet }: { attempt: string; sheet: Sheet }) {
  const queues = useRef(new Map<string, AnswerSaveQueue<Answer>>());
  const mounted = useRef(true);
  const [statuses, setStatuses] = useState<Record<string,string>>({});
  useEffect(() => {
    mounted.current = true;
    const current = queues.current;
    function pending() { return [...current.values()].some(q => q.hasUnsavedChanges()); }
    function flush() { current.forEach(q => void q.flush()); }
    function warn(event: BeforeUnloadEvent) {
      if (pending()) { flush(); event.preventDefault(); event.returnValue = true; }
    }
    function guard(event: MouseEvent) {
      if (pending() && event.target instanceof Element && event.target.closest('a[href]:not([href^="#"])')) {
        flush();
        if (!confirm("Some answers are still unsaved. Leave anyway?")) event.preventDefault();
      }
    }
    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", guard, true);
    document.addEventListener("visibilitychange", flush);
    return () => {
      mounted.current = false;
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("click", guard, true);
      document.removeEventListener("visibilitychange", flush);
      flush();
    };
  }, []);

  function queueFor(sid: string, q: Question) {
    const key = sid + q.id;
    const existing = queues.current.get(key);
    if (existing) return existing;
    // Only advance the compare-and-swap revision after a database acknowledgement.
    let expected = q.revision;
    let detail = "";
    const queue = new AnswerSaveQueue<Answer>(expected, async val => {
      detail = "Check your connection and retry.";
      for (let n = 0; n < 3; n++) {
        const { data, error, status } = await createClient().rpc("save_worksheet_answer",
          { aid: attempt, sid, qid: q.id, expected, val }).abortSignal(AbortSignal.timeout(12000));
        if (!error && data === expected + 1) { expected = data; return; }
        if (error?.code === "P0001") { detail = "Another edit was saved. Copy your answer and reload."; break; }
        if (status === 401 || status === 403) { detail = "Sign in again or check whether access has closed."; break; }
        if (status > 0 && status < 500 && status !== 429) { detail = "Check your answer format and length."; break; }
        if (n < 2) await new Promise(resolve => setTimeout(resolve, 600 * (n + 1)));
      }
      throw new Error(detail);
    }, state => {
      if (mounted.current) setStatuses(old => ({ ...old, [key]:
        state === "failed" ? "Save failed. " + detail : state === "saved" ? "Saved" : "Saving…" }));
    });
    queues.current.set(key, queue);
    return queue;
  }

  return <div className="mt-5 space-y-6">
    <p className="whitespace-pre-wrap">{sheet.instructions}</p>
    {!sheet.sections.length && <p>No sections are available yet.</p>}
    <nav className="flex flex-wrap gap-3">{sheet.sections.map(s =>
      <a key={s.id} href={"#"+s.id} className="rounded-full bg-orange-50 px-4 py-2 text-orange-800">{s.title}</a>)}</nav>
    {sheet.sections.map(s => <section key={s.id} id={s.id} className="space-y-5 border-t pt-5">
      <h2 className="text-xl font-bold">{s.title}</h2>
      {s.locked && <p>This section is closed or awaiting activation.</p>}
      {s.questions.map((q,i) => {
        const key = s.id + q.id;
        const status = statuses[key];
        return <div key={key}>
          <Field q={q} number={i+1} locked={s.locked} change={value => queueFor(s.id,q).update(value)} />
          <p role="status" className="mt-1 text-sm text-slate-600">{status}
            {status?.startsWith("Save failed") && <button className="ml-3 font-bold text-orange-700"
              onClick={() => queues.current.get(key)?.retry()}>Retry</button>}</p>
        </div>;
      })}
    </section>)}
  </div>;
}
