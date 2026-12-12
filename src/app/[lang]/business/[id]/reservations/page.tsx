import Link from "next/link";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { hasLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { PageShell } from "@/components/PageShell";
import { ActionForm, ItemButton } from "@/components/business/ActionForm";
import { AutoRefresh } from "@/components/business/AutoRefresh";
import { StaffAlerts } from "@/components/business/StaffAlerts";
import { MoveTable, ReservationSettingsForm } from "@/components/reservations/StaffTools";
import { CopyLink } from "@/components/reservations/CopyLink";
import { getCurrentUser } from "@/server/auth/session";
import { AccessDenied, getBusinessOverview } from "@/server/business/service";
import { can } from "@/server/business/permissions";
import { getReservationDay } from "@/server/reservations/service";
import { addDays } from "@/server/reservations/slots";
import { reservationAction } from "../../reservation-actions";

export default function ReservationsPage({ params, searchParams }: PageProps<"/[lang]/business/[id]/reservations">) {
  return (
    <Suspense fallback={<p className="p-6 text-muted">…</p>}>
      <Page params={params} searchParams={searchParams} />
    </Suspense>
  );
}

type SP = Promise<Record<string, string | string[] | undefined>>;

async function Page({ params, searchParams }: { params: Promise<{ lang: string; id: string }>; searchParams: SP }) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <PageShell lang={lang} title={dict.res.staffTitle} narrow={false}>
      <Day params={params} searchParams={searchParams} dict={dict} />
    </PageShell>
  );
}

const STATUS_STYLE: Record<string, string> = {
  requested: "bg-orange/20 text-navy",
  confirmed: "bg-green-100 text-green-900",
  seated: "bg-purple/15 text-purple",
  declined: "bg-black/5 text-muted line-through",
  cancelled: "bg-black/5 text-muted line-through",
  no_show: "bg-red-100 text-red-900",
};

async function Day({ params, searchParams, dict }: { params: Promise<{ lang: string; id: string }>; searchParams: SP; dict: Dictionary }) {
  const user = await getCurrentUser();
  const { lang, id } = await params;
  if (!user) redirect(`/${lang}/account/login?next=/${lang}/business/${id}/reservations`);
  const sp = await searchParams;
  let b, day;
  try {
    b = await getBusinessOverview(user.id, id);
    day = await getReservationDay(user.id, id, typeof sp.date === "string" ? sp.date : "");
  } catch (e) {
    if (e instanceof AccessDenied) notFound();
    throw e;
  }
  const t = dict.res;
  const errors = { ...dict.business.errors, ...t.errors };
  const act = reservationAction.bind(null, lang, id);
  const card = "rounded-3xl bg-white p-5 ring-1 ring-black/5";
  const dayLabel = new Date(`${day.date}T12:00:00Z`).toLocaleDateString(lang, { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  const active = day.reservations.filter((r) => ["requested", "confirmed", "seated"].includes(r.status));
  const guests = active.reduce((s, r) => s + r.party, 0);
  const ops: Record<string, { op: string; label: string; tone?: "danger"; confirm?: string }[]> = {
    requested: [
      { op: "confirm", label: t.ops.confirm },
      { op: "decline", label: t.ops.decline, tone: "danger", confirm: t.ops.declineConfirm },
    ],
    confirmed: [
      { op: "seat", label: t.ops.seat },
      { op: "noshow", label: t.ops.noshow },
      { op: "cancel", label: t.ops.cancel, tone: "danger", confirm: t.ops.cancelConfirm },
    ],
    seated: [{ op: "reopen", label: t.ops.reopen }],
    no_show: [{ op: "reopen", label: t.ops.reopen }],
  };
  return (
    <div className="space-y-6">
      <AutoRefresh seconds={30} channel={`b:${id}`} />
      <StaffAlerts businessId={id} t={dict.alerts} />
      <div>
        <Link href={`/${lang}/business/${id}`} className="text-sm font-semibold text-purple">← {b.name}</Link>
        <h2 className="text-2xl font-extrabold">{t.staffHeading.replace("{business}", b.name)}</h2>
        {!day.settings.enabled && <p className="mt-2 rounded-2xl bg-orange/10 px-4 py-3 text-sm">{t.offNote}</p>}
      </div>

      {day.settings.enabled && (
        <section className={card} aria-labelledby="link-h">
          <h3 id="link-h" className="mb-1 font-extrabold">{t.linkTitle}</h3>
          <p className="mb-2 text-sm text-muted">{t.linkLead}</p>
          <CopyLink url={day.bookingUrl} copy={t.copy} copied={t.copied} />
        </section>
      )}

      <nav className="flex flex-wrap items-center gap-2" aria-label={t.date}>
        <Link href={`?date=${addDays(day.date, -1)}`} className="min-h-11 rounded-2xl px-4 py-2.5 font-bold ring-1 ring-black/10">←</Link>
        <form method="get" className="flex items-center gap-2">
          <input type="date" name="date" defaultValue={day.date} aria-label={t.date} className="min-h-11 rounded-2xl border border-black/15 px-3" />
          <button className="min-h-11 rounded-2xl px-4 font-bold ring-1 ring-black/10">{t.show}</button>
        </form>
        <Link href={`?date=${addDays(day.date, 1)}`} className="min-h-11 rounded-2xl px-4 py-2.5 font-bold ring-1 ring-black/10">→</Link>
        <Link href="?" className="min-h-11 rounded-2xl px-4 py-2.5 font-bold text-purple">{t.today}</Link>
      </nav>

      <section aria-labelledby="day-h" className="space-y-3">
        <h3 id="day-h" className="text-xl font-extrabold first-letter:uppercase">
          {dayLabel} · {t.summary.replace("{n}", String(active.length)).replace("{g}", String(guests))}
        </h3>
        {day.reservations.length === 0 ? (
          <p className="text-muted">{t.none}</p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {day.reservations.map((r) => (
              <li key={r.id} className={`${card} space-y-2 ${r.status === "requested" ? "ring-2 ring-orange" : ""}`}>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-lg font-extrabold tabular-nums">
                    {r.time}–{r.end} · {r.name}
                  </p>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${STATUS_STYLE[r.status]}`}>{t.status[r.status]}</span>
                </div>
                <p className="text-sm">
                  👥 {r.party} · {r.source === "online" ? `🌐 ${t.online}` : `📞 ${t.byStaff}`}
                  {r.phone && (
                    <>
                      {" · "}
                      <a href={`tel:${r.phone}`} className="font-semibold text-purple underline">{r.phone}</a>
                    </>
                  )}
                  {r.email && <span className="break-all text-muted"> · {r.email}</span>}
                </p>
                {r.note && <p className="rounded-xl bg-black/5 px-3 py-2 text-sm">💬 {r.note}</p>}
                <div className="flex flex-wrap items-center gap-2">
                  {["requested", "confirmed"].includes(r.status) ? (
                    <MoveTable action={act} id={r.id} tableId={r.tableId} tables={day.tables} label={t.table} errors={errors} />
                  ) : (
                    r.table && <span className="text-sm font-semibold">{t.table} {r.table}</span>
                  )}
                  {(ops[r.status] ?? []).map((o) => (
                    <ItemButton key={o.op} action={act} op={o.op} id={r.id} label={o.label} tone={o.tone} confirmText={o.confirm} errors={errors} />
                  ))}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={card} aria-labelledby="new-h">
        <h3 id="new-h" className="mb-3 text-xl font-extrabold">{t.newTitle}</h3>
        <ActionForm action={act} submitLabel={t.newSubmit} busyLabel={dict.auth.busy} messages={{ resCreated: t.created, saved: t.created }} errors={errors} className="grid gap-3 sm:grid-cols-2">
          <input type="hidden" name="op" value="create" />
          <label className="block">
            <span className="mb-1 block text-sm font-bold">{t.name}</span>
            <input name="name" required maxLength={60} className="min-h-11 w-full rounded-xl border border-black/15 px-3" />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-bold">{t.phone}</span>
            <input name="phone" type="tel" maxLength={30} className="min-h-11 w-full rounded-xl border border-black/15 px-3" />
          </label>
          <div className="flex gap-3">
            <label className="block">
              <span className="mb-1 block text-sm font-bold">{t.date}</span>
              <input name="date" type="date" required defaultValue={day.date} className="min-h-11 rounded-xl border border-black/15 px-3" />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-bold">{t.time}</span>
              <input name="time" type="time" required step={300} defaultValue="20:00" className="min-h-11 rounded-xl border border-black/15 px-3" />
            </label>
          </div>
          <div className="flex gap-3">
            <label className="block">
              <span className="mb-1 block text-sm font-bold">{t.party}</span>
              <input name="party" type="number" min={1} max={50} required defaultValue={4} className="min-h-11 w-20 rounded-xl border border-black/15 px-3" />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-bold">{t.table}</span>
              <select name="tableId" defaultValue="" className="min-h-11 rounded-xl border border-black/15 bg-white px-2">
                <option value="">{t.autoTable}</option>
                {day.tables.map((tb) => (
                  <option key={tb.id} value={tb.id}>
                    {t.table} {tb.label} ({tb.seats})
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="block sm:col-span-2">
            <span className="mb-1 block text-sm font-bold">{t.note}</span>
            <input name="note" maxLength={200} className="min-h-11 w-full rounded-xl border border-black/15 px-3" />
          </label>
        </ActionForm>
      </section>

      {can(b.role, "business.edit") && (
        <section className={card} aria-labelledby="set-h">
          <h3 id="set-h" className="mb-3 text-xl font-extrabold">{t.settingsTitle}</h3>
          <ReservationSettingsForm action={act} s={day.settings} t={t.settings} errors={errors} />
        </section>
      )}
    </div>
  );
}
