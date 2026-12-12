"use client";

import { useActionState, useState } from "react";
import type { FormState } from "@/app/[lang]/business/actions";

type L = { save: string; scoreOf: string; winner: string; auto: string; table: string; correct: string };

/** Uitslag invoeren of corrigeren. Bij gelijke scores in een knock-out kies je zelf de winnaar. */
export function ResultForm({
  action,
  matchId,
  a,
  b,
  scoreA,
  scoreB,
  table,
  done,
  t,
  errors,
}: {
  action: (s: FormState, fd: FormData) => Promise<FormState>;
  matchId: string;
  a: string;
  b: string;
  scoreA: number | null;
  scoreB: number | null;
  table: string | null;
  done: boolean;
  t: L;
  errors: Record<string, string>;
}) {
  const [state, formAction, pending] = useActionState(action, { status: "idle" } as FormState);
  const [open, setOpen] = useState(!done);
  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className="min-h-9 rounded-xl px-3 text-xs font-semibold ring-1 ring-black/10">
        ✎ {t.correct}
      </button>
    );
  const inp = "min-h-11 w-20 rounded-xl border border-black/15 px-2 text-center tabular-nums";
  return (
    <form action={formAction} className="space-y-2">
      <input type="hidden" name="op" value="result" />
      <input type="hidden" name="id" value={matchId} />
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-xs font-semibold">
          {t.scoreOf.replace("{name}", a)}
          <input name="scoreA" inputMode="numeric" defaultValue={scoreA ?? ""} className={`${inp} block`} />
        </label>
        <label className="text-xs font-semibold">
          {t.scoreOf.replace("{name}", b)}
          <input name="scoreB" inputMode="numeric" defaultValue={scoreB ?? ""} className={`${inp} block`} />
        </label>
        <label className="text-xs font-semibold">
          {t.winner}
          <select name="winner" defaultValue="" className="block min-h-11 rounded-xl border border-black/15 bg-white px-2">
            <option value="">{t.auto}</option>
            <option value="a">{a}</option>
            <option value="b">{b}</option>
          </select>
        </label>
        <label className="text-xs font-semibold">
          {t.table}
          <input name="table" maxLength={20} defaultValue={table ?? ""} className="block min-h-11 w-16 rounded-xl border border-black/15 px-2" />
        </label>
        <button disabled={pending} className="min-h-11 rounded-xl bg-orange px-4 font-bold text-navy disabled:opacity-50">{t.save}</button>
      </div>
      {state.status === "error" && <p role="alert" className="text-sm font-semibold text-red-700">{errors[state.error] ?? errors.unknown}</p>}
    </form>
  );
}
