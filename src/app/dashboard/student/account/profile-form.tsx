"use client";

import { useActionState, useState } from "react";
import { saveProfile } from "./actions";

export type StudentDetails = { student_name: string; guardian_name: string; phone: string; age_grade: string; country: string; region: string; city: string };
const fields: { name: keyof StudentDetails; label: string; autoComplete?: string; required?: boolean; maxLength: number }[] = [
  { name: "student_name", label: "Student name", required: true, maxLength: 120 }, { name: "guardian_name", label: "Parent / guardian name", maxLength: 120 },
  { name: "phone", label: "WhatsApp / mobile number", autoComplete: "tel", maxLength: 30 }, { name: "age_grade", label: "Age / grade", maxLength: 80 },
  { name: "country", label: "Country", autoComplete: "country-name", maxLength: 100 }, { name: "region", label: "State / province", autoComplete: "address-level1", maxLength: 100 }, { name: "city", label: "City / town", autoComplete: "address-level2", maxLength: 100 },
];

export function ProfileForm({ details }: { details: StudentDetails }) {
  const [state, action, pending] = useActionState(saveProfile, { message: "", success: false });
  const [values, setValues] = useState(details);
  return <form action={action} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"><div className="grid gap-5 md:grid-cols-2">{fields.map(({ name, label, autoComplete, required, maxLength }) => <label key={name} className="text-sm font-bold text-slate-700">{label}{required && <span aria-hidden="true" className="text-orange-600"> *</span>}<input name={name} required={required} autoComplete={autoComplete} value={values[name]} onChange={(event) => setValues((current) => ({ ...current, [name]: event.target.value }))} maxLength={maxLength} className="mt-2 block w-full rounded-xl border border-slate-300 px-4 py-3 font-normal outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100" /></label>)}</div>{state.message && <p role="status" className={`mt-5 text-sm ${state.success ? "text-emerald-700" : "text-red-700"}`}>{state.message}</p>}<button disabled={pending} className="mt-6 rounded-xl bg-[#e85f24] px-5 py-3 text-sm font-bold text-white hover:bg-orange-700 disabled:opacity-60">{pending ? "Saving…" : "Save profile"}</button></form>;
}
