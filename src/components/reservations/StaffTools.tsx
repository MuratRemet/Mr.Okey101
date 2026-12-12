"use client";

import { useActionState, useState } from "react";
import type { FormState } from "@/app/[lang]/business/actions";
import type { ReservationSettings } from "@/server/reservations/slots";

type Act = (s: FormState, fd: FormData) => Promise<FormState>;

/** Reservering naar een andere tafel verplaatsen. */
export function MoveTable({ action, id, tableId, tables, label, errors }: { action: Act; id: string; tableId: string | null; tables: { id: string; label: string; seats: number }[]; label: string; errors: Record<string, string> }) {
  const [state, formAction, pending] = useActionState(action, { status: "idle" } as FormState);
  return (
    <form action={formAction} className="inline-flex items-center gap-1">
      <input type="hidden" name="op" value="move" />
      <input type="hidden" name="id" value={id} />
      <select name="tableId" defaultValue={tableId ?? ""} aria-label={label} onChange={(e) => e.currentTarget.form?.requestSubmit()} disabled={pending} className="min-h-10 rounded-xl border border-black/15 bg-white px-2 text-sm font-semibold">
        {tables.map((t) => (
          <option key={t.id} value={t.id}>
            {label} {t.label} ({t.seats})
          </option>
        ))}
      </select>
      {state.status === "error" && <span role="alert" className="text-xs text-red-700">{errors[state.error] ?? errors.unknown}</span>}
    </form>
  );
}

type ST = {
  enabled: string;
  autoConfirm: string;
  autoConfirmHint: string;
  duration: string;
  slot: string;
  minNotice: string;
  maxDays: string;
  maxParty: string;
  hold: string;
  holdHint: string;
  hours: string;
  hoursHint: string;
  closed: string;
  days: string[];
  save: string;
  saving: string;
  saved: string;
  minutes: string;
};

/** Instellingen: aan/uit, automatisch bevestigen, duur, openingstijden per dag. */
export function ReservationSettingsForm({ action, s, t, errors }: { action: Act; s: ReservationSettings; t: ST; errors: Record<string, string> }) {
  const [state, formAction, pending] = useActionState(action, { status: "idle" } as FormState);
  const [open, setOpen] = useState(s.hours.map((h) => !!h));
  const num = (name: string, label: string, value: number, min: number, max: number, step = 1, hint?: string) => (
    <label className="block">
      <span className="mb-1 block text-sm font-bold">{label}</span>
      <input name={name} type="number" inputMode="numeric" min={min} max={max} step={step} defaultValue={value} className="min-h-11 w-28 rounded-xl border border-black/15 px-3" />
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
  const order = [1, 2, 3, 4, 5, 6, 0]; // maandag eerst
  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="op" value="settings" />
      <label className="flex items-center gap-3 text-lg font-bold">
        <input type="checkbox" name="enabled" defaultChecked={s.enabled} className="h-6 w-6" /> {t.enabled}
      </label>
      <label className="flex items-start gap-3">
        <input type="checkbox" name="autoConfirm" defaultChecked={s.autoConfirm} className="mt-1 h-5 w-5" />
        <span>
          <span className="font-bold">{t.autoConfirm}</span>
          <span className="block text-xs text-muted">{t.autoConfirmHint}</span>
        </span>
      </label>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        {num("durationMinutes", `${t.duration} (${t.minutes})`, s.durationMinutes, 30, 480, 15)}
        <label className="block">
          <span className="mb-1 block text-sm font-bold">{t.slot}</span>
          <select name="slotMinutes" defaultValue={s.slotMinutes} className="min-h-11 rounded-xl border border-black/15 bg-white px-3">
            {[15, 30, 60].map((m) => (
              <option key={m} value={m}>
                {m} {t.minutes}
              </option>
            ))}
          </select>
        </label>
        {num("minNoticeMinutes", `${t.minNotice} (${t.minutes})`, s.minNoticeMinutes, 0, 2880, 15)}
        {num("maxDaysAhead", t.maxDays, s.maxDaysAhead, 1, 180)}
        {num("maxPartySize", t.maxParty, s.maxPartySize, 1, 50)}
        {num("holdMinutes", `${t.hold} (${t.minutes})`, s.holdMinutes, 0, 240, 5, t.holdHint)}
      </div>
      <fieldset className="space-y-2">
        <legend className="font-bold">{t.hours}</legend>
        <p className="text-xs text-muted">{t.hoursHint}</p>
        {order.map((d) => (
          <div key={d} className="flex flex-wrap items-center gap-2">
            <label className="flex w-28 items-center gap-2 font-semibold">
              <input type="checkbox" name={`open${d}`} checked={open[d]} onChange={(e) => setOpen(open.map((x, i) => (i === d ? e.target.checked : x)))} className="h-5 w-5" />
              {t.days[d]}
            </label>
            {open[d] ? (
              <>
                <input type="time" name={`from${d}`} defaultValue={s.hours[d]?.open ?? "12:00"} aria-label={`${t.days[d]} open`} className="min-h-10 rounded-xl border border-black/15 px-2" />
                <span>–</span>
                <input type="time" name={`to${d}`} defaultValue={s.hours[d]?.close ?? "01:00"} aria-label={`${t.days[d]} close`} className="min-h-10 rounded-xl border border-black/15 px-2" />
              </>
            ) : (
              <span className="text-sm text-muted">{t.closed}</span>
            )}
          </div>
        ))}
      </fieldset>
      {state.status === "error" && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-800">{errors[state.error] ?? errors.unknown}</p>}
      {state.status === "ok" && <p role="status" className="rounded-xl bg-green-50 px-3 py-2 text-sm text-green-900">{t.saved}</p>}
      <button disabled={pending} className="min-h-12 rounded-2xl bg-orange px-5 font-bold text-navy disabled:opacity-60">{pending ? t.saving : t.save}</button>
    </form>
  );
}
