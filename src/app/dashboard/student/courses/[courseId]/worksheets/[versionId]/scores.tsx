import { calculateAssessmentResult, type ScoreItem } from "@/lib/assessment/scoring";

export type Mark = ScoreItem & { attempted: boolean; feedback?: string | null };
export type Timing = {
  mode: string; ideal: number | null; start: string | null; end: string | null;
  deadline: string | null; required: boolean; blocked: boolean; items: Mark[];
  trials: Record<string,{limit:number; count:number; correct:boolean}> | null;
};

export function duration(seconds:number) {
  return Math.floor(seconds/60) + ":" + String(Math.floor(seconds%60)).padStart(2,"0");
}

export function Scores({ items, threshold, date, section }: {
  items: Mark[]; threshold?: number; date: string;
  section?: { title: string; idealSeconds: number | null; elapsedSeconds: number | null };
}) {
  if (!items.length) return <p>Submitted · No marked questions</p>;
  const attempted = items.filter(m => m.attempted).length;
  const correct = items.filter(m => m.attempted && m.earned === m.possible).length;
  const incorrect = items.filter(m => m.attempted && m.earned !== null && m.earned < m.possible).length;
  const result = calculateAssessmentResult(items, threshold ?? 0);
  return <div role="status" className="my-4 space-y-3 rounded-xl border border-emerald-200 bg-emerald-50 p-5">
    {section && <h3 className="font-bold">{section.title} scoresheet</h3>}
    <p className="text-sm">Submitted {new Date(date).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})} IST</p>
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {Object.entries({Attempted: attempted+" / "+items.length, Correct: correct+" / "+items.length, Incorrect: incorrect, Unattempted: items.length-attempted}).map(([label,value]) =>
        <div key={label}><dt className="text-sm">{label}</dt><dd className="font-bold">{value}</dd></div>)}
    </dl>
    {section && <dl className="grid grid-cols-2 gap-3 text-sm">
      <div><dt>Ideal time</dt><dd>{section.idealSeconds === null ? "Unspecified" : duration(section.idealSeconds)}</dd></div>
      <div><dt>Actual time</dt><dd>{section.elapsedSeconds === null ? "Unavailable" : duration(section.elapsedSeconds)}</dd></div>
    </dl>}
    <p className="font-bold">{result.status==="pending" ? "Provisional marks" : "Marks"} · {result.earned} / {result.possible}</p>
    {threshold !== undefined && items.some(item => item.feedback) && <div>
      <h3 className="font-semibold">Evaluation feedback</h3>
      <ul className="mt-2 list-disc space-y-2 pl-5">
        {items.map((item, index) => item.feedback && <li key={index} className="whitespace-pre-wrap break-words">{item.feedback}</li>)}
      </ul>
    </div>}
    {result.status==="pending" ? <p>{result.pending} pending administrator evaluation</p> :
      threshold !== undefined && <p>{result.percentage}% · {result.passed ? "Pass" : "Fail"} · Pass mark {threshold}%</p>}
  </div>;
}
