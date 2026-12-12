"use client";

import { useActionState, useState } from "react";
import type { FormState } from "@/app/[lang]/business/actions";
import type { VenueProfile } from "@/server/venues/profile";
import type { Dictionary } from "@/i18n/dictionaries";

type T = Dictionary["venue"];

export function ProfileForm({ action, p, t, days, errors }: { action: (s: FormState, fd: FormData) => Promise<FormState>; p: VenueProfile; t: T; days: string[]; errors: Record<string, string> }) {
  const [state, formAction, pending] = useActionState(action, { status: "idle" } as FormState);
  const [open, setOpen] = useState(p.hours.map((h) => !!h));
  const inp = "min-h-11 w-full rounded-xl border border-black/15 bg-white px-3";
  const field = (name: keyof VenueProfile, label: string, extra: Record<string, string | number> = {}) => (
    <label className="block">
      <span className="mb-1 block text-sm font-bold">{label}</span>
      <input name={name} defaultValue={String(p[name] ?? "")} className={inp} {...extra} />
    </label>
  );
  return (
    <form action={formAction} className="space-y-5">
      <label className="flex items-start gap-3 rounded-2xl bg-orange/10 p-4">
        <input type="checkbox" name="listed" defaultChecked={p.listed} className="mt-1 h-6 w-6" />
        <span>
          <span className="text-lg font-bold">{t.listed}</span>
          <span className="block text-sm text-muted">{t.listedHint}</span>
        </span>
      </label>
      <label className="block">
        <span className="mb-1 block text-sm font-bold">{t.description}</span>
        <textarea name="description" maxLength={600} rows={4} defaultValue={p.description} placeholder={t.descriptionPh} className={`${inp} py-2`} />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        {field("address", t.address, { maxLength: 120, autoComplete: "street-address" })}
        <div className="grid grid-cols-[1fr_2fr] gap-2">
          {field("postalCode", t.postalCode, { maxLength: 12, autoComplete: "postal-code" })}
          {field("city", t.city, { maxLength: 60, autoComplete: "address-level2" })}
        </div>
        {field("phone", t.phone, { maxLength: 30, type: "tel" })}
        {field("website", t.website, { maxLength: 200, placeholder: "kahve-evi.nl" })}
        {field("instagram", "Instagram", { maxLength: 100, placeholder: "@kahve.evi" })}
      </div>
      <fieldset className="space-y-2">
        <legend className="font-bold">{t.hours}</legend>
        <p className="text-xs text-muted">{t.hoursHint}</p>
        {[1, 2, 3, 4, 5, 6, 0].map((d) => (
          <div key={d} className="flex flex-wrap items-center gap-2">
            <label className="flex w-28 items-center gap-2 font-semibold">
              <input type="checkbox" name={`open${d}`} checked={open[d]} onChange={(e) => setOpen(open.map((x, i) => (i === d ? e.target.checked : x)))} className="h-5 w-5" />
              {days[d]}
            </label>
            {open[d] ? (
              <>
                <input type="time" name={`from${d}`} defaultValue={p.hours[d]?.open ?? "12:00"} aria-label={`${days[d]} open`} className="min-h-10 rounded-xl border border-black/15 px-2" />
                <span>–</span>
                <input type="time" name={`to${d}`} defaultValue={p.hours[d]?.close ?? "01:00"} aria-label={`${days[d]} close`} className="min-h-10 rounded-xl border border-black/15 px-2" />
              </>
            ) : (
              <span className="text-sm text-muted">{t.closed}</span>
            )}
          </div>
        ))}
      </fieldset>
      <label className="flex items-center gap-3">
        <input type="checkbox" name="showMenu" defaultChecked={p.showMenu} className="h-5 w-5" /> {t.showMenu}
      </label>
      {state.status === "error" && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-800">{errors[state.error] ?? errors.unknown}</p>}
      {state.status === "ok" && <p role="status" className="rounded-xl bg-green-50 px-3 py-2 text-sm text-green-900">{t.saved}</p>}
      <button disabled={pending} className="min-h-12 rounded-2xl bg-orange px-5 font-bold text-navy disabled:opacity-60">{t.save}</button>
    </form>
  );
}
