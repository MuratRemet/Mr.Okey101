"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import type { Dictionary } from "@/i18n/dictionaries";
import type { BookState } from "@/app/[lang]/r/[id]/actions";

type T = Dictionary["res"];
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ""));
const addDays = (d: string, n: number) => {
  const [y, m, dd] = d.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, dd + n)).toISOString().slice(0, 10);
};

export function BookingForm(props: {
  t: T;
  lang: string;
  businessId: string;
  businessName: string;
  today: string;
  maxDaysAhead: number;
  maxParty: number;
  autoConfirm: boolean;
  user: { name: string; verified: boolean } | null;
  action: (s: BookState, fd: FormData) => Promise<BookState>;
}) {
  const { t, lang, businessId, businessName, today, maxDaysAhead, maxParty, autoConfirm, user, action } = props;
  const [state, formAction, pending] = useActionState(action, { status: "idle" } as BookState);
  const [date, setDate] = useState(today);
  const [party, setParty] = useState(Math.min(4, maxParty));
  const [slots, setSlots] = useState<{ time: string; available: boolean }[] | null>(null);
  const [time, setTime] = useState("");
  const days = useMemo(() => Array.from({ length: Math.min(14, maxDaysAhead + 1) }, (_, i) => addDays(today, i)), [today, maxDaysAhead]);
  const label = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString(lang, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

  useEffect(() => {
    let stop = false;
    fetch(`/api/r/${businessId}/availability?date=${date}&party=${party}`)
      .then((r) => r.json())
      .then((j: { slots?: { time: string; available: boolean }[] }) => {
        if (stop) return;
        setSlots(j.slots ?? []);
        setTime((cur) => (j.slots?.some((s) => s.time === cur && s.available) ? cur : ""));
      })
      .catch(() => !stop && setSlots([]));
    return () => {
      stop = true;
      setSlots(null);
    };
  }, [businessId, date, party, state]);

  if (state.status === "ok")
    return (
      <div className="space-y-3 rounded-3xl bg-white p-6 ring-1 ring-black/5">
        <p className="text-4xl">{state.confirmed ? "✅" : "⏳"}</p>
        <h2 className="text-2xl font-extrabold">{state.confirmed ? t.doneConfirmed : t.doneRequested}</h2>
        <p>{fill(t.doneLine, { business: businessName, date: label(state.date), time: state.time, party: state.party })}</p>
        <p className="text-sm text-muted">{t.doneMail}</p>
        <a href={`/${lang}/account/reservations`} className="inline-flex min-h-12 items-center rounded-2xl bg-navy px-5 font-bold text-white">{t.myReservations}</a>
      </div>
    );

  const card = "rounded-3xl bg-white p-5 ring-1 ring-black/5 space-y-3";
  return (
    <form action={formAction} className="space-y-4">
      <h2 className="text-2xl font-extrabold">{businessName}</h2>
      <p className="text-muted">{autoConfirm ? t.leadAuto : t.leadRequest}</p>
      <input type="hidden" name="date" value={date} />
      <input type="hidden" name="time" value={time} />

      <section className={card} aria-labelledby="party-h">
        <h3 id="party-h" className="font-extrabold">{t.party}</h3>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-labelledby="party-h">
          {Array.from({ length: maxParty }, (_, i) => i + 1).map((n) => (
            <button key={n} type="button" role="radio" aria-checked={party === n} onClick={() => setParty(n)} className={`h-12 w-12 rounded-2xl text-lg font-bold ring-1 ${party === n ? "bg-navy text-white ring-navy" : "ring-black/10"}`}>
              {n}
            </button>
          ))}
        </div>
        <input type="hidden" name="party" value={party} />
      </section>

      <section className={card} aria-labelledby="date-h">
        <h3 id="date-h" className="font-extrabold">{t.date}</h3>
        <div className="flex gap-2 overflow-x-auto pb-1" role="radiogroup" aria-labelledby="date-h">
          {days.map((d) => (
            <button key={d} type="button" role="radio" aria-checked={date === d} onClick={() => setDate(d)} className={`min-h-14 shrink-0 rounded-2xl px-3 text-sm font-bold ring-1 ${date === d ? "bg-navy text-white ring-navy" : "ring-black/10"}`}>
              {d === today ? t.today : label(d)}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-sm">
          {t.otherDate}
          <input type="date" min={today} max={addDays(today, maxDaysAhead)} value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className="min-h-11 rounded-xl border border-black/15 px-2" />
        </label>
      </section>

      <section className={card} aria-labelledby="time-h">
        <h3 id="time-h" className="font-extrabold">{t.time}</h3>
        {slots === null ? (
          <p className="text-muted">{t.loading}</p>
        ) : slots.length === 0 ? (
          <p className="text-muted">{t.noSlots}</p>
        ) : (
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-6" role="radiogroup" aria-labelledby="time-h">
            {slots.map((s) => (
              <button
                key={s.time}
                type="button"
                role="radio"
                aria-checked={time === s.time}
                disabled={!s.available}
                onClick={() => setTime(s.time)}
                className={`min-h-12 rounded-2xl font-bold tabular-nums ring-1 disabled:bg-black/5 disabled:text-black/30 disabled:line-through ${time === s.time ? "bg-orange text-navy ring-orange" : "ring-black/10"}`}
              >
                {s.time}
              </button>
            ))}
          </div>
        )}
        {slots && slots.length > 0 && slots.every((s) => !s.available) && <p className="text-sm font-semibold text-red-800">{t.fullDay}</p>}
      </section>

      {!user ? (
        <div className={card}>
          <p>{t.loginFirst}</p>
          <div className="flex flex-wrap gap-2">
            <a href={`/${lang}/account/login?next=/${lang}/r/${businessId}`} className="inline-flex min-h-12 items-center rounded-2xl bg-navy px-5 font-bold text-white">{t.login}</a>
            <a href={`/${lang}/account/register?next=/${lang}/r/${businessId}`} className="inline-flex min-h-12 items-center rounded-2xl px-5 font-bold ring-1 ring-black/10">{t.register}</a>
          </div>
        </div>
      ) : !user.verified ? (
        <p className="rounded-2xl bg-orange/15 px-4 py-3 font-semibold">{t.errors.unverified}</p>
      ) : (
        <section className={card}>
          <p className="text-sm">{fill(t.bookingAs, { name: user.name })}</p>
          <label className="block">
            <span className="mb-1 block text-sm font-bold">{t.phone}</span>
            <input name="phone" type="tel" maxLength={30} autoComplete="tel" className="min-h-12 w-full rounded-2xl border border-black/15 px-4" />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-bold">{t.note}</span>
            <input name="note" maxLength={200} placeholder={t.notePlaceholder} className="min-h-12 w-full rounded-2xl border border-black/15 px-4" />
          </label>
          {state.status === "error" && <p role="alert" className="rounded-2xl bg-red-50 px-4 py-3 font-semibold text-red-800">{(t.errors as Record<string, string>)[state.error] ?? t.errors.unknown}</p>}
          <button disabled={pending || !time} className="min-h-14 w-full rounded-2xl bg-orange text-lg font-extrabold text-navy disabled:opacity-50">
            {time ? fill(t.submit, { time, party }) : t.pickTime}
          </button>
        </section>
      )}
    </form>
  );
}
