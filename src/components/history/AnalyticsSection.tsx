import type { Dictionary } from "@/i18n/dictionaries";
import type { getBusinessAnalytics } from "@/server/analytics/service";
import { money } from "@/lib/money";
import { Bars } from "./GameList";

type A = Awaited<ReturnType<typeof getBusinessAnalytics>>;
type T = Dictionary["stats2"];

/** Omzet, producten, reserveringen en sparen (alleen eigenaar/manager). */
export function AnalyticsSection({ a, t, lang, weekdays, csvHref }: { a: A; t: T; lang: string; weekdays: string[]; csvHref: string }) {
  const card = "rounded-3xl bg-white p-5 ring-1 ring-black/5";
  const m = (c: number) => money(c, a.currency, lang);
  const lbl = (l: string, i: number) => {
    const every = Math.max(1, Math.ceil(a.labels.length / 8));
    if (i % every) return "";
    if (a.bucket === "month") return new Date(`${l}-15T12:00:00Z`).toLocaleDateString(lang, { month: "short" });
    return new Date(`${l}T12:00:00Z`).toLocaleDateString(lang, { day: "numeric", month: "numeric", timeZone: "UTC" });
  };
  const tile = (label: string, value: string | number, sub?: string) => (
    <li className="rounded-3xl bg-white p-4 ring-1 ring-black/5">
      <div className="text-xs font-semibold text-muted">{label}</div>
      <div className="text-2xl font-extrabold tabular-nums">{value}</div>
      {sub && <div className="text-xs text-muted">{sub}</div>}
    </li>
  );
  const maxQ = Math.max(1, ...a.topItems.map((x) => x.quantity));
  const status = ["confirmed", "seated", "no_show", "cancelled", "declined", "requested"] as const;
  return (
    <section className="space-y-4" aria-labelledby="biz2-h">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="biz2-h" className="text-xl font-extrabold">💶 {t.title}</h3>
        <a href={csvHref} download className="inline-flex min-h-11 items-center rounded-2xl px-4 font-bold ring-1 ring-black/10">⬇ {t.csv}</a>
      </div>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {tile(t.revenue, m(a.revenue.totalCents))}
        {tile(t.bills, a.revenue.bills, `${t.avgBill}: ${m(a.revenue.avgBillCents)}`)}
        {tile(t.orders, a.orders.count, a.orders.cancelled ? `${t.cancelled}: ${a.orders.cancelled}` : undefined)}
        {tile(t.reservations, a.reservations.total, `${t.guests}: ${a.reservations.guests}`)}
      </ul>
      <div className={`${card} grid gap-6 sm:grid-cols-2`}>
        <Bars title={`${t.revenuePer[a.bucket]} (${a.currency})`} values={a.revenue.series.map((c) => Math.round(c / 100))} labels={a.labels.map(lbl)} />
        <Bars title={t.gamesPer[a.bucket]} values={a.games.series} labels={a.labels.map(lbl)} />
        <Bars title={t.revenueByHour} values={a.revenue.byHour.map((c) => Math.round(c / 100))} labels={a.revenue.byHour.map((_, h) => (h % 3 === 0 ? String(h) : ""))} />
        <Bars title={t.revenueByWeekday} values={a.revenue.byWeekday.map((c) => Math.round(c / 100))} labels={[1, 2, 3, 4, 5, 6, 0].map((d) => weekdays[d].slice(0, 2))} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className={card} aria-labelledby="top-h">
          <h4 id="top-h" className="mb-2 font-extrabold">{t.topItems}</h4>
          {a.topItems.length === 0 ? (
            <p className="text-sm text-muted">{t.noOrders}</p>
          ) : (
            <ol className="space-y-1.5 text-sm">
              {a.topItems.map((x, i) => (
                <li key={x.name}>
                  <div className="flex justify-between gap-2">
                    <span>
                      {i + 1}. <span className="font-semibold">{x.name}</span>
                    </span>
                    <span className="tabular-nums">
                      {x.quantity}× · {m(x.revenueCents)}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-black/5">
                    <div className="h-full rounded-full bg-orange" style={{ width: `${(x.quantity / maxQ) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
        <section className={card} aria-labelledby="resv-h">
          <h4 id="resv-h" className="mb-2 font-extrabold">{t.reservationsTitle}</h4>
          {a.reservations.total === 0 ? (
            <p className="text-sm text-muted">{t.noReservations}</p>
          ) : (
            <>
              <p className="mb-2 text-sm">
                {t.noShowRate}: <b>{a.reservations.noShowRate}%</b> · {t.onlineShare}: <b>{a.reservations.onlineShare}%</b>
              </p>
              <ul className="grid grid-cols-2 gap-1 text-sm">
                {status.map((s) => (
                  <li key={s} className="flex justify-between rounded-lg bg-black/5 px-2 py-1">
                    <span>{t.status[s]}</span>
                    <span className="font-bold tabular-nums">{a.reservations.byStatus[s] ?? 0}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
          <h4 className="mb-1 mt-4 font-extrabold">⭐ {t.loyaltyTitle}</h4>
          <p className="text-sm">
            {t.members}: <b>{a.loyalty.activeMembers}</b> · {t.issued}: <b>{a.loyalty.issued}</b> · {t.redeemed}: <b>{a.loyalty.redeemed}</b>
          </p>
        </section>
      </div>
    </section>
  );
}
