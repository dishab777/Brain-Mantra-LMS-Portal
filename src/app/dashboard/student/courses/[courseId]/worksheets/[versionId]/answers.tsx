"use client";

import { Scores, duration, type Timing } from "./scores";
import { useEffectEvent, useEffect, useRef, useState } from "react";
import { AnswerSaveQueue } from "@/lib/assessment/save-queue";
import { createClient } from "@/lib/supabase/client";
import { visibleHeading } from "@/lib/assessment/section-visibility";

type Answer = string | string[] | boolean;
type Question = {
  id: string; type: string; prompt: string; options: string[];
  answer: Answer | null; revision: number;
};
type Sheet = {
  timing: Record<string,Timing>; now:string; finished:string|null; threshold:number;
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

export function Answers({ attempt, sheet: initial }: { attempt: string; sheet: Sheet }) {
  const [sheet,setSheet]=useState(initial);
  const revisions=useRef(new Map<string,number>());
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
        let response;
        try {
          response = await createClient().rpc("save_worksheet_answer",
            { aid: attempt, sid, qid: q.id, expected, val }).abortSignal(AbortSignal.timeout(12000));
        } catch {
          if (n < 2) await new Promise(resolve => setTimeout(resolve, 600 * (n + 1)));
          continue;
        }
        const { data, error, status } = response;
        if (!error && data === expected + 1) { expected = data; revisions.current.set(key,data); return; }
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

  const [busy, setBusy] = useState(false);
  const guard = useRef(false);
  const [error, setError] = useState("");
  const [visibleSections, setVisibleSections] = useState<string[]>([]);
  const [pageVisible, setPageVisible] = useState(false);
  const automaticStarts = useRef(new Set<string>());

  useEffect(() => {
    function updateVisibility() { setPageVisible(document.visibilityState === "visible"); }
    updateVisibility();
    document.addEventListener("visibilitychange", updateVisibility);
    return () => document.removeEventListener("visibilitychange", updateVisibility);
  }, []);

  useEffect(() => {
    const observer = new IntersectionObserver(entries => {
      setVisibleSections(previous => {
        const visible = new Set(previous);
        for (const entry of entries) {
          if (entry.isIntersecting) visible.add(entry.target.id);
          else visible.delete(entry.target.id);
        }
        return [...visible];
      });
    }, { threshold: 0.5 });
    for (const section of sheet.sections) {
      const heading = document.getElementById(`section-heading-${section.id}`);
      if (heading) observer.observe(heading);
    }
    return () => observer.disconnect();
  }, [sheet.sections]);

  const [now, setNow] = useState(Date.parse(sheet.now));
  useEffect(() => {
    const origin = performance.now();
    const timer = setInterval(() => setNow(Date.parse(sheet.now)+performance.now()-origin), 500);
    return () => clearInterval(timer);
  }, [sheet.now]);

  async function act(op:string, sid?:string, question?:Question) {
    if (guard.current) return;
    guard.current = true;
    setBusy(true);
    setError("");
    try {
      if (op !== "expire") {
        const saved = await Promise.all([...queues.current.values()].map(queue => queue.drain()));
        if (saved.includes(false)) {
          setError("Some answers could not be saved. Retry those answers before continuing.");
          return;
        }
      }
      if (op==="submit" && !confirm("Submit this section? Answers will be locked, including blanks.")) return;
      if (op==="final" && !confirm("Submit this worksheet permanently? Unstarted optional sections will be skipped. You cannot change answers after submission.")) return;
      const client = createClient();
      const { error: failure } = await client.rpc("assessment_action", {
        aid:attempt, op, sid, qid:question?.id, rev:question ? revisions.current.get(sid!+question.id) ?? question.revision : undefined
      });
      if (failure) throw Error();
      const {data,error} = await client.rpc("assessment_state",{aid:attempt});
      if (error || !data) throw Error();
      setSheet(data);

      for (const id of Object.keys(data.timing)) {
        if (data.timing[id].end) for (const key of queues.current.keys()) {
          if (key.startsWith(id)) queues.current.delete(key);
        }
      }
    } catch {
      setError("Could not confirm the change. Check your access and saved answers, then retry or reload.");
    } finally { guard.current=false; setBusy(false); }
  }

  const expire = useEffectEvent((id:string) => { void act("expire",id); });
  const enter = useEffectEvent((id:string) => { void act("enter", id); });
  useEffect(() => {
    if (busy || sheet.finished || error || !pageVisible) return;
    const id = visibleSections.map(value => value.replace(/^section-heading-/, ""))
      .find(value => {
        const heading = document.getElementById(`section-heading-${value}`);
        const rect = heading?.getBoundingClientRect();
        const visible = rect && visibleHeading(rect, window.innerWidth, window.innerHeight);
        return visible && sheet.timing[value] && !sheet.timing[value].start &&
          !sheet.timing[value].end && !sheet.timing[value].blocked && !automaticStarts.current.has(value);
      });
    if (id) {
      automaticStarts.current.add(id);
      enter(id);
    }
  }, [visibleSections, pageVisible, busy, sheet, error]);
  useEffect(() => {
    if (busy || sheet.finished || error) return;
    const expired = Object.entries(sheet.timing ?? {}).find(([,t])=>!t.blocked && !t.end && t.deadline && Date.parse(t.deadline)<=now);
    if (expired) {
      const timer = setTimeout(() => expire(expired[0]), 25);
      return () => clearTimeout(timer);
    }
  },[busy,now,sheet,error]);

  const button="rounded-xl bg-orange-600 px-4 py-2 font-bold text-white disabled:opacity-50";
  const complete = sheet.sections.length>0 && sheet.sections.every(s=>{
    const t=sheet.timing[s.id];
    return t.end || (!t.required && !t.start);
  }) && sheet.sections.some(s=>sheet.timing[s.id].end);
  return <div className="mt-5 space-y-6" aria-busy={busy}>
    <p className="whitespace-pre-wrap">{sheet.instructions}</p>
    {!sheet.sections.length && <p>No sections are available yet.</p>}
    <nav className="flex flex-wrap gap-3">{sheet.sections.map(s =>
      <a key={s.id} href={"#"+s.id} className="rounded-full bg-orange-50 px-4 py-2 text-orange-800">{s.title}</a>)}</nav>
    {sheet.sections.map(s => {
      const t=sheet.timing[s.id];
      const expired=!!t.deadline && now>=Date.parse(t.deadline);
      const closed=!!sheet.finished || !!t.end || expired || t.blocked;
      const elapsed=t.start ? Math.max(0,(Math.min(t.end?Date.parse(t.end):now,t.deadline?Date.parse(t.deadline):Infinity)-Date.parse(t.start))/1000) : 0;
      return <section key={s.id} id={s.id} className="space-y-5 border-t pt-5">
        <h2 id={"section-heading-"+s.id} className="text-xl font-bold">{s.title} {!t.required && "· Optional"}</h2>
        {t.mode==="grading" && !t.end ? <p>Countdown · {duration(t.deadline?Math.max(0,Math.ceil((Date.parse(t.deadline)-now)/1000)):t.ideal??0)}</p> :
          <p>Ideal time · {t.ideal?duration(t.ideal):"Unspecified"} · {t.end?"Time taken":"Stopwatch"} {duration(elapsed)}</p>}
        {t.blocked && <p>Section locked</p>}
        {!t.start && !closed && <button className={button} disabled={busy} onClick={()=>act("enter",s.id)}>Enter section</button>}
        {t.start && s.questions.length > 1 && <nav aria-label={s.title+" questions"} className="flex flex-wrap gap-2">
          {s.questions.map((q,i) => <a key={q.id} href={"#"+s.id+q.id}
            aria-label={"Question "+(i+1)} className="rounded-lg border px-3 py-2 font-semibold text-blue-900 hover:bg-blue-50">{i+1}</a>)}
        </nav>}
        {t.start && s.questions.map((q,i) => {
          const key=s.id+q.id;
          const trial=t.trials?.[q.id];
          const locked=trial && (trial.correct || trial.count>=trial.limit);
          const status=statuses[key];
          return <div key={key} id={key} className="scroll-mt-8">
            <Field key={t.end || key} q={q} number={i+1} locked={closed || busy || !!locked} change={value => queueFor(s.id,q).update(value)} />
            {!closed && <p role="status" className="mt-1 text-sm text-slate-600">{status}
              {status?.startsWith("Save failed") && <button className="ml-3 font-bold text-orange-700"
                onClick={() => queues.current.get(key)?.retry()}>Retry</button>}</p>}
            {trial && !closed && <p className="mt-2 text-sm">{trial.correct?"Correct · Locked":locked?"Incorrect · Locked":<>
              {trial.count>0 && "Incorrect · "}{trial.limit-trial.count} tries left
              <button disabled={busy} className="ml-3 font-bold text-orange-700" onClick={()=>act("check",s.id,q)}>Check answer</button></>}</p>}
          </div>;
        })}
        {t.end ? <Scores items={t.items} date={t.end} section={{
          title: s.title, idealSeconds: t.ideal, elapsedSeconds: t.start ? elapsed : null,
        }}/> : t.start && !sheet.finished &&
          <button disabled={busy || t.blocked} className={button} onClick={()=>act("submit",s.id)}>Submit Section</button>}
      </section>;
    })}
    {sheet.finished ? <section><h2 className="text-xl font-bold">Overall result</h2>
      <Scores date={sheet.finished} items={Object.values(sheet.timing).flatMap(t=>t.items)} threshold={sheet.threshold}/></section>
      : <div className="space-y-3 rounded-xl bg-slate-50 p-4">
          {!complete && <p>Submit each required section and any optional sections you started before finishing.</p>}
          <button className={button} disabled={!complete || busy} onClick={()=>act("final")}>Final Submit</button>
        </div>}
    {busy && <p role="status">Confirming with the academy…</p>}
    {error && <p className="sticky bottom-2 bg-red-50 p-3 text-red-800" role="alert">{error}</p>}
  </div>;
}
