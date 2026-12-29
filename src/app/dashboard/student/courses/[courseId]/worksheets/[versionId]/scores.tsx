import { calculateAssessmentResult, type ScoreItem } from "@/lib/assessment/scoring";

export type Mark = ScoreItem & { attempted: boolean };
export type Timing = {
  mode: string; ideal: number | null; start: string | null; end: string | null;
  deadline: string | null; required: boolean; blocked: boolean; items: Mark[];
  trials: Record<string,{limit:number; count:number; correct:boolean}> | null;
};

export function duration(seconds:number) {
  return Math.floor(seconds/60) + ":" + String(Math.floor(seconds%60)).padStart(2,"0");
}

export function Scores({ items, threshold, date }: { items: Mark[]; threshold?: number; date: string }) {
  if (!items.length) return <p>Submitted · No marked questions</p>;
  const attempted = items.filter(m => m.attempted).length;
  const correct = items.filter(m => m.attempted && m.earned === m.possible).length;
  const incorrect = items.filter(m => m.attempted && m.earned !== null && m.earned < m.possible).length;
  const result = calculateAssessmentResult(items, threshold ?? 0);
  return <div role="status" className="my-4 space-y-3 rounded-xl border border-emerald-200 bg-emerald-50 p-5">
    <p className="text-sm">Submitted {new Date(date).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})} IST</p>
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {Object.entries({Attempted: attempted+" / "+items.length, Correct: correct, Incorrect: incorrect, Unattempted: items.length-attempted}).map(([label,value]) =>
        <div key={label}><dt className="text-sm">{label}</dt><dd className="font-bold">{value}</dd></div>)}
    </dl>
    <p className="font-bold">{result.status==="pending" ? "Provisional marks" : "Marks"} · {result.earned} / {result.possible}</p>
    {result.status==="pending" ? <p>{result.pending} pending administrator evaluation</p> :
      threshold !== undefined && <p>{result.percentage}% · {result.passed ? "Pass" : "Fail"} · Pass mark {threshold}%</p>}
  </div>;
}
