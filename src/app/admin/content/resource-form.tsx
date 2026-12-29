
"use client";

import { useFormStatus } from "react-dom";
import type { ReactNode } from "react";

function Buttons({ existing }: { existing: boolean }) {
  const { pending } = useFormStatus();
  return <div className="flex flex-wrap gap-3">
    <button disabled={pending} className="rounded-lg bg-orange-700 px-4 py-2 font-semibold text-white">
      {pending ? "Saving…" : existing ? "Save resource" : "Upload resource"}
    </button>
    {existing && <button type="submit" name="operation" value="remove" formNoValidate disabled={pending}
      className="rounded-lg border px-4 py-2 font-semibold text-red-800">Remove resource</button>}
  </div>;
}

export function ResourceForm({ action, existing, children }: {
  action: (form: FormData) => Promise<void>; existing: boolean; children: ReactNode;
}) {
  return <form action={action} className="grid min-w-0 grid-cols-1 gap-3 [&_input]:min-w-0 [&_textarea]:min-w-0" onChange={(event) => {
    if (event.target instanceof HTMLInputElement) event.target.setCustomValidity("");
  }} onSubmit={(event) => {
    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const file = event.currentTarget.elements.namedItem("file") as HTMLInputElement | null;
    const selected = file?.files?.[0];
    if (submitter?.value !== "remove" && selected && selected.size > 4_000_000) {
      event.preventDefault();
      file?.setCustomValidity("Choose a file no larger than 4 MB.");
      file?.reportValidity();
      return;
    }
    if (existing && (submitter?.value === "remove" || selected) &&
        !window.confirm(submitter?.value === "remove" ? "Remove this resource?" : "Replace the current file?")) {
      event.preventDefault();
    }
  }}>
    {children}
    <Buttons existing={existing}/>
  </form>;
}
