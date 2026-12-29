"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { loginStudent, requestReset, savePassword } from "./password-actions";

const field = "mt-1 block w-full rounded-xl border border-slate-300 bg-white px-4 py-3 font-normal focus:outline-orange-500";
const button = "w-full rounded-xl bg-orange-600 px-4 py-3 font-bold text-white hover:bg-orange-700 disabled:opacity-60";

function Secret({ confirm = false, login = false }) {
  const [visible, show] = useState(false);
  return <div className="relative">
    <label className="text-sm font-semibold">{confirm ? "Confirm password" : login ? "Password" : "New password"}
      <input required name={confirm ? "confirmation" : "password"} type={visible ? "text" : "password"}
        autoComplete={login ? "current-password" : "new-password"} className={field+" pr-20"} maxLength={72} minLength={login ? 1 : 15}/>
    </label>
    <button type="button" aria-pressed={visible} onClick={() => show(!visible)}
      className="absolute right-3 bottom-3 text-sm font-bold text-orange-800">{visible ? "Hide" : "Show"}</button>
  </div>;
}

export function StudentLogin() {
  const [message, action, pending] = useActionState(loginStudent, "");
  const [notice, reset, waiting] = useActionState(requestReset, "");
  const [forgot, toggle] = useState(false);
  return <div className="mt-6 border-t border-slate-200 pt-5">
    <h2 className="mb-3 font-bold">{forgot ? "Reset your password" : "Sign in with a password"}</h2>
    {forgot ? <form action={reset} className="space-y-3">
      <label className="text-sm font-semibold">Account email<input name="email" required type="email" autoComplete="email" className={field}/></label>
      <button disabled={waiting} className={button}>{waiting ? "Requesting…" : "Send reset link"}</button>
      <p role="status" className="text-sm">{notice}</p>
    </form> : <form action={action} className="space-y-3">
      <label className="block text-sm font-semibold">Username or email<input name="username" autoComplete="username" autoCapitalize="none" required maxLength={254} className={field}/></label>
      <Secret login/>
      <button disabled={pending} className={button}>{pending ? "Signing in…" : "Log in"}</button>
      {message && <p role="alert" className="text-sm text-red-800">{message}</p>}
    </form>}
    <button type="button" onClick={() => toggle(!forgot)} className="mt-3 text-sm font-bold text-orange-800">{forgot ? "Back to login" : "Forgot password?"}</button>
  </div>;
}

function Username({ name }: { name: string }) {
  const [label, set] = useState("Copy username");
  return <div className="my-3 flex flex-wrap items-center gap-3">
    <strong className="select-all font-mono text-lg">{name}</strong>
    <button className="text-sm font-bold text-orange-800" onClick={async () => {
      try { await navigator.clipboard.writeText(name); set("Copied"); }
      catch { set("Select the username to copy it"); }
    }}>{label}</button>
  </div>;
}

export function Security({ name, ready, welcome, reset }: {name:string; ready:boolean; welcome:boolean; reset:boolean}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [message, action, pending] = useActionState(savePassword, "");
  const [open, setOpen] = useState(reset);
  useEffect(() => {
    if (welcome && !ready) dialog.current?.showModal();
    if (welcome || reset) history.replaceState(null, "", location.pathname);
  }, [welcome, ready, reset]);
  return <section className="rounded-2xl border border-orange-200 bg-white p-6">
    <dialog ref={dialog} className="m-auto w-[92%] max-w-md rounded-2xl p-6 backdrop:bg-slate-950/60">
      <h2 className="text-xl font-bold">Your student username is ready</h2>
      <Username name={name}/>
      <p>Save your username and create a password to sign in without Google. You can also set it later in My account.</p>
      <button className={button+" mt-5"} onClick={() => {dialog.current?.close(); setOpen(true);}}>Set a password</button>
      <button className="mt-4 w-full" onClick={() => dialog.current?.close()}>Maybe later</button>
    </dialog>
    <h2 className="font-bold">Student username</h2>
    <Username name={name}/>
    <p className="text-sm text-slate-600">Account active · Password {ready ? "enabled" : "not set"}</p>
    <button className="mt-3 font-bold text-orange-800" onClick={() => setOpen(!open)}>{open ? "Cancel" : ready ? "Change password" : "Set a password"}</button>
    {open && <form action={action} className="mt-4 max-w-md space-y-4">
      <p className="text-sm">Use at least 15 characters with 6 distinct characters, up to 72 bytes. Other sessions will be signed out.</p>
      <Secret/><Secret confirm/>
      <button disabled={pending} className={button}>{pending ? "Saving…" : "Save password"}</button>
      <p role="status">{message}</p>
    </form>}
  </section>;
}
