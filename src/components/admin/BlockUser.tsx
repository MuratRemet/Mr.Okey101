"use client";

import { useActionState, useState } from "react";
import type { FormState } from "@/app/[lang]/business/actions";

/** Blokkeren met een korte reden (komt in het logboek) en een bevestigingsvraag. */
export function BlockUser({
  action,
  id,
  t,
  errors,
}: {
  action: (s: FormState, fd: FormData) => Promise<FormState>;
  id: string;
  t: { block: string; reason: string; blockConfirm: string; cancel: string };
  errors: Record<string, string>;
}) {
  const [state, formAction, pending] = useActionState(action, { status: "idle" } as FormState);
  const [open, setOpen] = useState(false);
  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className="min-h-10 rounded-xl px-3 text-sm font-semibold text-red-700 ring-1 ring-red-200">
        ⛔ {t.block}
      </button>
    );
  return (
    <form action={formAction} onSubmit={(e) => !window.confirm(t.blockConfirm) && e.preventDefault()} className="flex w-full flex-wrap items-center gap-2">
      <input type="hidden" name="op" value="block" />
      <input type="hidden" name="id" value={id} />
      <input name="reason" maxLength={200} placeholder={t.reason} aria-label={t.reason} className="min-h-10 flex-1 rounded-xl border border-black/15 px-3 text-sm" />
      <button disabled={pending} className="min-h-10 rounded-xl bg-red-700 px-3 text-sm font-bold text-white disabled:opacity-50">{t.block}</button>
      <button type="button" onClick={() => setOpen(false)} className="min-h-10 rounded-xl px-3 text-sm ring-1 ring-black/10">{t.cancel}</button>
      {state.status === "error" && <span role="alert" className="w-full text-xs text-red-700">{errors[state.error] ?? errors.unknown}</span>}
    </form>
  );
}
