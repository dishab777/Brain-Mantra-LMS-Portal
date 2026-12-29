"use client";
import {useState} from "react";
const question=()=>({prompt:"",type:"numerical",marks:1,options:"",key:"",retries:""});
const section=()=>({title:"",mode:"practice",presentation:"single",seconds:"",questions:[question()]});
export function Builder({courses,action}:{courses:{id:string;title:string}[];action:(f:FormData)=>Promise<void>}){
 const [sections,set]=useState([section()]);
 function edit(change:(draft:typeof sections)=>void){const draft=structuredClone(sections);change(draft);set(draft);}
 return <details className="rounded-xl border bg-white p-5"><summary>Create worksheet</summary><form action={action} className="mt-4 grid grid-cols-1 gap-4 [&_input]:max-w-full [&_input]:border [&_select]:max-w-full [&_select]:border [&_textarea]:min-w-0 [&_textarea]:border">
 <select name="course" required aria-label="Course">{courses.map(c=><option key={c.id} value={c.id}>{c.title}</option>)}</select><input name="title" required placeholder="Worksheet title"/><textarea name="instructions" placeholder="Instructions"/>
 {sections.map((s,i)=><fieldset key={i} className="grid min-w-0 grid-cols-1 gap-2 rounded-lg border p-3"><legend>Section {i+1}</legend>
 <input required placeholder="Section title" value={s.title} onChange={e=>edit(d=>{d[i].title=e.target.value})}/>
 <label>Mode <select value={s.mode} onChange={e=>edit(d=>{d[i].mode=e.target.value})}>{["practice","grading","mentor"].map(v=><option key={v}>{v}</option>)}</select></label>
 <label>Presentation <select value={s.presentation} onChange={e=>edit(d=>{d[i].presentation=e.target.value})}>{["single","ten","table"].map(v=><option key={v}>{v}</option>)}</select></label>
 <label>Ideal time (seconds) <input type="number" min="1" required={s.mode==="grading"} value={s.seconds} onChange={e=>edit(d=>{d[i].seconds=e.target.value})}/></label>
 {s.questions.map((q,j)=><fieldset key={j} className="grid min-w-0 grid-cols-1 gap-2 rounded bg-slate-50 p-3"><legend>Question {j+1}</legend>
 <select value={q.type} onChange={e=>edit(d=>{d[i].questions[j].type=e.target.value})}>{["numerical","fill_blank","multiple_choice","multiple_select","true_false","matching","image_based","short_answer","long_answer"].map(v=><option key={v}>{v}</option>)}</select>
 <textarea required placeholder="Question prompt" value={q.prompt} onChange={e=>edit(d=>{d[i].questions[j].prompt=e.target.value})}/>
 <textarea placeholder="Choices or image URL, one per line" value={q.options} onChange={e=>edit(d=>{d[i].questions[j].options=e.target.value})}/>
 <textarea required={!["image_based","short_answer","long_answer"].includes(q.type)&&s.mode!=="mentor"} placeholder="Answer key (multiple select: one per line)" value={q.key} onChange={e=>edit(d=>{d[i].questions[j].key=e.target.value})}/>
 <label>Marks <input required type="number" min=".01" step=".01" value={q.marks} onChange={e=>edit(d=>{d[i].questions[j].marks=Number(e.target.value)})}/></label>
 <label>Retry limit <input type="number" min="1" max="3" value={q.retries} onChange={e=>edit(d=>{d[i].questions[j].retries=e.target.value})}/></label>
 {j>0&&<button type="button" onClick={()=>edit(d=>{const a=d[i].questions;[a[j-1],a[j]]=[a[j],a[j-1]]})}>Move up</button>}
 {s.questions.length>1&&<button type="button" onClick={()=>edit(d=>{d[i].questions.splice(j,1)})}>Remove question</button>}</fieldset>)}
 <button type="button" onClick={()=>edit(d=>{d[i].questions.push(question())})}>Add question</button></fieldset>)}
 <button type="button" onClick={()=>set([...sections,section()])}>Add section</button>
 <input type="hidden" name="sections" value={JSON.stringify(sections.map(s=>({...s,seconds:s.seconds||null,questions:s.questions.map(q=>({...q,retries:q.retries||null,options:q.options.split("\n").filter(Boolean),key:q.type==="true_false"?q.key.toLowerCase()==="true":q.type==="multiple_select"?q.key.split("\n"):q.key}))})))}/>
 <button disabled={!courses.length} className="rounded-xl bg-orange-700 p-3 font-bold text-white">Save draft for preview</button></form></details>;
}