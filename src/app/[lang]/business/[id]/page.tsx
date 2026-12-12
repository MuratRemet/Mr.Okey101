import Link from "next/link";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { hasLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { PageShell } from "@/components/PageShell";
import { ActionForm, ItemButton, ReleaseForm } from "@/components/business/ActionForm";
import { AutoRefresh } from "@/components/business/AutoRefresh";
import { StaffAlerts } from "@/components/business/StaffAlerts";
import { getLiveStatuses, type TableLiveStatus } from "@/server/table/service";
import { getCurrentUser } from "@/server/auth/session";
import { can } from "@/server/business/permissions";
import { AccessDenied, getBusinessOverview } from "@/server/business/service";
import { createLocationAction, createTablesAction, itemAction } from "../actions";

import { upcomingByTable } from "@/server/reservations/service";

export default function BusinessPage({ params }: PageProps<"/[lang]/business/[id]">) {
  // De zaak-id is pas bij het verzoek bekend: daarom staat de hele pagina binnen <Suspense>.
  return (
    <Suspense fallback={<p className="p-6 text-muted">…</p>}>
      <Page params={params} />
    </Suspense>
  );
}

async function Page({ params }: { params: Promise<{ lang: string; id: string }> }) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <PageShell lang={lang} title={dict.business.title} narrow={false}>
      <Overview params={params} dict={dict} />
    </PageShell>
  );
}

const input = "mt-1 block min-h-12 w-full rounded-xl border border-black/15 bg-white px-3 text-base font-normal";
const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k: string) => v[k] ?? "");

async function Overview({ params, dict }: { params: Promise<{ lang: string; id: string }>; dict: Dictionary }) {
  const { lang, id } = await params;
  const user = await getCurrentUser();
  if (!user) redirect(`/${lang}/account/login`);
  let b;
  try {
    b = await getBusinessOverview(user.id, id);
  } catch (e) {
    if (e instanceof AccessDenied) notFound();
    throw e;
  }
  const t = dict.business;
  const live = await getLiveStatuses(user.id, b.id);
  const booked = await upcomingByTable(b.id);
  const act = itemAction.bind(null, lang, b.id);
  const manageTables = can(b.role, "tables.manage");
  const manageQr = can(b.role, "qr.manage");
  const blockTables = can(b.role, "tables.block");
  const manageLocations = can(b.role, "locations.manage");
  const tableCount = b.locations.reduce((n, l) => n + l.tables.length, 0);

  return (
    <div className="space-y-6">
      <AutoRefresh channel={`b:${b.id}`} />
      <StaffAlerts businessId={b.id} t={dict.alerts} />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link href={`/${lang}/business`} className="text-sm font-semibold text-purple">← {t.back}</Link>
          <h2 className="text-3xl font-extrabold">{b.name}</h2>
          <p className="text-sm text-muted">
            {t.yourRole}: {t.roles[b.role]} · {b.country} · {b.currency}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={`/${lang}/business/${b.id}/settings`} className="inline-flex min-h-12 items-center rounded-2xl bg-white px-5 font-bold text-ink ring-1 ring-black/10">
            ⚙ {t.settings}
          </Link>
          {can(b.role, "orders.handle") && (
            <Link href={`/${lang}/business/${b.id}/orders`} className="inline-flex min-h-12 items-center rounded-2xl bg-orange px-5 font-bold text-navy">
              🧾 {t.ordersLink}
            </Link>
          )}
          <Link href={`/${lang}/business/${b.id}/menu`} className="inline-flex min-h-12 items-center rounded-2xl bg-white px-5 font-bold text-ink ring-1 ring-black/10">
            🍵 {t.menuLink}
          </Link>
          <Link href={`/${lang}/business/${b.id}/stats`} className="inline-flex min-h-12 items-center rounded-2xl bg-white px-5 font-bold text-ink ring-1 ring-black/10">
            📊 {t.statsLink}
          </Link>
          {can(b.role, "reservations.manage") && (
            <Link href={`/${lang}/business/${b.id}/reservations`} className="inline-flex min-h-12 items-center rounded-2xl bg-white px-5 font-bold text-ink ring-1 ring-black/10">
              📅 {dict.res.link}
            </Link>
          )}
          {can(b.role, "business.edit") && (
            <Link href={`/${lang}/business/${b.id}/profile`} className="inline-flex min-h-12 items-center rounded-2xl bg-white px-5 font-bold text-ink ring-1 ring-black/10">
              🏪 {dict.venue.profileLink}
            </Link>
          )}
          {can(b.role, "loyalty.redeem") && (
            <Link href={`/${lang}/business/${b.id}/loyalty`} className="inline-flex min-h-12 items-center rounded-2xl bg-white px-5 font-bold text-ink ring-1 ring-black/10">
              ⭐ {dict.loyal.link}
            </Link>
          )}
          {can(b.role, "tournaments.manage") && (
            <Link href={`/${lang}/business/${b.id}/tournaments`} className="inline-flex min-h-12 items-center rounded-2xl bg-white px-5 font-bold text-ink ring-1 ring-black/10">
              🏆 {dict.tour.link}
            </Link>
          )}
          {can(b.role, "members.manage") && (
            <Link href={`/${lang}/business/${b.id}/team`} className="inline-flex min-h-12 items-center rounded-2xl bg-white px-5 font-bold text-ink ring-1 ring-black/10">
              👥 {t.team.link}
            </Link>
          )}
          {manageQr && tableCount > 0 && (
            <Link href={`/${lang}/business/${b.id}/qr`} className="inline-flex min-h-12 items-center rounded-2xl bg-navy px-5 font-bold text-white">
              {t.printQr}
            </Link>
          )}
        </div>
      </div>

      {b.locations.map((l) => (
        <section key={l.id} className="rounded-3xl bg-white p-5 ring-1 ring-black/5" aria-labelledby={`loc-${l.id}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 id={`loc-${l.id}`} className="text-xl font-extrabold">
              {l.name} {l.city && <span className="text-base font-normal text-muted">· {l.city}</span>}
            </h3>
            {manageLocations && l.tables.length === 0 && b.locations.length > 1 && (
              <ItemButton action={act} op="archiveLocation" id={l.id} label={t.archiveLocation} tone="danger" errors={t.errors} confirmText={fill(t.archiveLocationConfirm, { name: l.name })} />
            )}
          </div>

          {l.tables.length === 0 ? (
            <p className="mt-3 text-muted">{t.noTables}</p>
          ) : (
            <ul className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {l.tables.map((tb) => (
                <li key={tb.id} className={`rounded-2xl p-3 ring-1 ${tb.blocked ? "bg-surface ring-black/10" : "ring-black/5"}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-lg font-extrabold">
                      {t.table} {tb.label}
                    </span>
                    <StatusBadge t={t} blocked={tb.blocked} live={live[tb.id]} />
                  </div>
                  {booked.get(tb.id) && (
                    <p className={`mt-1 rounded-lg px-2 py-1 text-xs font-bold ${booked.get(tb.id)!.holding ? "bg-orange/20 text-navy" : "bg-black/5"}`}>
                      📅 {dict.res.reservedAt.replace("{time}", booked.get(tb.id)!.time)} · {booked.get(tb.id)!.name} ({booked.get(tb.id)!.party})
                    </p>
                  )}
                  {live[tb.id] && (
                    <p className="mt-1 text-xs text-muted">
                      {t.playersN.replace("{n}", String(live[tb.id].players))}
                      {live[tb.id].lastActivityAt &&
                        ` · ${t.sinceMin.replace("{n}", String(Math.max(0, Math.round((Date.parse(live[tb.id].nowAt) - Date.parse(live[tb.id].lastActivityAt!)) / 60000))))}`}
                    </p>
                  )}
                  <div className="mt-2 flex flex-wrap gap-1">
                    {tb.qrCode && (
                      <a href={`/${lang}/t/${tb.qrCode}`} className="inline-flex min-h-10 items-center rounded-xl px-3 text-sm font-semibold text-purple ring-1 ring-black/10">
                        {t.openTable}
                      </a>
                    )}
                    {blockTables && (
                      <ItemButton action={act} op={tb.blocked ? "unblock" : "block"} id={tb.id} label={tb.blocked ? t.unblock : t.block} errors={t.errors} />
                    )}
                    {manageQr && (
                      <ItemButton action={act} op="replaceQr" id={tb.id} label={t.replaceQr} errors={t.errors} confirmText={fill(t.replaceConfirm, { label: tb.label })} />
                    )}
                    {manageTables && !live[tb.id] && (
                      <ItemButton action={act} op="archiveTable" id={tb.id} label={t.archive} tone="danger" errors={t.errors} confirmText={fill(t.archiveConfirm, { label: tb.label })} />
                    )}
                  </div>
                  {blockTables && live[tb.id] && (
                    <ReleaseForm action={act} id={tb.id} label={t.release} reasonLabel={t.releaseReason} confirmText={fill(t.releaseConfirm, { label: tb.label })} errors={t.errors} />
                  )}
                </li>
              ))}
            </ul>
          )}

          {manageTables && (
            <div className="mt-5 border-t border-black/5 pt-4">
              <h4 className="mb-2 font-bold">{t.addTables}</h4>
              <ActionForm action={createTablesAction.bind(null, lang, b.id)} submitLabel={t.add} busyLabel={dict.auth.busy} messages={{ created: t.created, skipped: t.skipped, saved: t.saved }} errors={t.errors}>
                <input type="hidden" name="locationId" value={l.id} />
                <label className="block text-sm font-bold">
                  {t.tableLabels}
                  <input name="labels" required maxLength={400} placeholder="1-10" aria-describedby={`hint-${l.id}`} className={input} />
                  <span id={`hint-${l.id}`} className="mt-1 block text-xs font-normal text-muted">{t.tableLabelsHint}</span>
                </label>
              </ActionForm>
            </div>
          )}
        </section>
      ))}

      {manageLocations && (
        <section className="rounded-3xl bg-white p-5 ring-1 ring-black/5" aria-labelledby="add-loc-h">
          <h3 id="add-loc-h" className="mb-3 text-lg font-extrabold">{t.addLocation}</h3>
          <ActionForm action={createLocationAction.bind(null, lang, b.id)} submitLabel={t.add} busyLabel={dict.auth.busy} messages={{ created: t.created, skipped: t.skipped, saved: t.saved }} errors={t.errors}>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm font-bold">
                {t.locationNameShort}
                <input name="name" required minLength={2} maxLength={120} className={input} />
              </label>
              <label className="block text-sm font-bold">
                {t.city}
                <input name="city" maxLength={80} className={input} />
              </label>
            </div>
          </ActionForm>
        </section>
      )}
    </div>
  );
}

function StatusBadge({ t, blocked, live }: { t: Dictionary["business"]; blocked: boolean; live?: TableLiveStatus }) {
  // Kleur én tekst/icoon, zodat de status ook zonder kleur leesbaar is.
  const [cls, text] = live
    ? live.status === "takeover"
      ? ["bg-purple/15 text-purple", `⚑ ${t.statusTakeover}`]
      : live.status === "playing"
        ? ["bg-red-100 text-red-900", `● ${t.statusPlaying}`]
        : ["bg-orange/20 text-ink", `◐ ${t.statusWaiting}`]
    : blocked
      ? ["bg-black/10 text-ink", `⛔ ${t.statusBlocked}`]
      : ["bg-green-100 text-green-900", `✓ ${t.statusFree}`];
  return <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${cls}`}>{text}</span>;
}
