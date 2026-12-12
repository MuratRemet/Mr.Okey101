import Link from "next/link";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { hasLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { PageShell } from "@/components/PageShell";
import { Bars, GameList } from "@/components/history/GameList";
import { getCurrentUser } from "@/server/auth/session";
import { AccessDenied, getBusinessOverview } from "@/server/business/service";
import { STAT_PERIODS, getBusinessStats } from "@/server/history/service";
import { can } from "@/server/business/permissions";
import { getBusinessAnalytics } from "@/server/analytics/service";
import { AnalyticsSection } from "@/components/history/AnalyticsSection";

export default function StatsPage({ params, searchParams }: PageProps<"/[lang]/business/[id]/stats">) {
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
    <PageShell lang={lang} title={dict.history.statsTitle} narrow={false}>
      <Stats params={params} searchParams={searchParams} dict={dict} />
    </PageShell>
  );
}

const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ""));

async function Stats({ params, searchParams, dict }: { params: Promise<{ lang: string; id: string }>; searchParams: SP; dict: Dictionary }) {
  const user = await getCurrentUser();
  const { lang, id } = await params;
  if (!user) redirect(`/${lang}/account/login`);
  const sp = await searchParams;
  const asked = Number(sp.days);
  const days = (STAT_PERIODS as readonly number[]).includes(asked) ? asked : 30;
  let b, data, analytics;
  try {
    b = await getBusinessOverview(user.id, id);
    data = await getBusinessStats(user.id, id, days);
    analytics = can(b.role, "analytics.view") ? await getBusinessAnalytics(user.id, id, days) : null;
  } catch (e) {
    if (e instanceof AccessDenied) notFound();
    throw e;
  }
  const t = dict.history;
  const s = data.stats;
  const hours = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}${t.biz.hourUnit} ${m % 60}m` : `${m}m`);
  const tile = (label: string, value: string | number) => (
    <li className="rounded-3xl bg-navy p-4 text-white">
      <div className="text-xs font-semibold text-white/70">{label}</div>
      <div className="text-3xl font-extrabold tabular-nums">{value}</div>
    </li>
  );
  const card = "rounded-3xl bg-white p-5 ring-1 ring-black/5";
  return (
    <div className="space-y-6">
      <div>
        <Link href={`/${lang}/business/${id}`} className="text-sm font-semibold text-purple">← {b.name}</Link>
        <h2 className="text-2xl font-extrabold">{fill(t.statsHeading, { business: b.name })}</h2>
      </div>
      <nav aria-label={t.period} className="flex flex-wrap gap-2">
        {STAT_PERIODS.map((d) => (
          <Link key={d} href={`/${lang}/business/${id}/stats?days=${d}`} aria-current={d === days ? "page" : undefined} className={`inline-flex min-h-11 items-center rounded-2xl px-4 font-bold ring-1 ${d === days ? "bg-purple text-white ring-purple" : "bg-white ring-black/10"}`}>
            {fill(t.lastDays, { n: d })}
          </Link>
        ))}
      </nav>
      {analytics && <AnalyticsSection a={analytics} t={dict.stats2} lang={lang} weekdays={dict.res.settings.days} csvHref={`/api/business/${id}/analytics?days=${days}`} />}
      {analytics && <h3 className="pt-2 text-xl font-extrabold">🎲 {dict.stats2.gamesTitle}</h3>}
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {tile(t.biz.sessions, s.sessions)}
        {tile(t.biz.games, s.games)}
        {tile(t.biz.hands, s.hands)}
        {tile(t.biz.avgTime, hours(s.avgMinutes))}
      </ul>
      <p className="text-sm text-muted">
        {t.biz.totalTime}: {hours(s.totalMinutes)} · {t.biz.finished}: {s.finishedGames} · {t.biz.accounts}: {s.accountPlayers} · {t.biz.guests}: {s.guestPlayers}
      </p>

      {s.sessions === 0 ? (
        <p className={card}>{t.biz.empty}</p>
      ) : (
        <>
          <section className={`${card} grid gap-6 sm:grid-cols-2`} aria-label={t.biz.busy}>
            <Bars title={t.biz.byWeekday} values={s.byWeekday} labels={t.weekdays} />
            <Bars title={t.biz.byHour} values={s.byHour} labels={s.byHour.map((_, h) => (h % 3 === 0 ? String(h) : ""))} />
          </section>
          <section className={card} aria-labelledby="pt-h">
            <h3 id="pt-h" className="mb-2 text-xl font-extrabold">{t.biz.perTable}</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-muted">
                    <th className="py-2 pr-2 font-semibold">{t.biz.tableCol}</th>
                    <th className="py-2 pr-2 text-right font-semibold">{t.biz.sessions}</th>
                    <th className="py-2 pr-2 text-right font-semibold">{t.biz.games}</th>
                    <th className="py-2 pr-2 text-right font-semibold">{t.biz.hands}</th>
                    <th className="py-2 text-right font-semibold">{t.biz.totalTime}</th>
                  </tr>
                </thead>
                <tbody>
                  {s.perTable.map((r) => (
                    <tr key={r.tableId} className="border-t border-black/5">
                      <td className="py-2 pr-2 font-bold">{fill(t.table, { label: data.tables[r.tableId] ?? "?" })}</td>
                      <td className="py-2 pr-2 text-right tabular-nums">{r.sessions}</td>
                      <td className="py-2 pr-2 text-right tabular-nums">{r.games}</td>
                      <td className="py-2 pr-2 text-right tabular-nums">{r.hands}</td>
                      <td className="py-2 text-right tabular-nums">{hours(r.minutes)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
      <section aria-labelledby="rc-h" className="space-y-3">
        <h3 id="rc-h" className="text-xl font-extrabold">{t.biz.recent}</h3>
        <GameList games={data.recent} t={t} lang={lang} tz={data.timezone} />
      </section>
      <p className="text-xs text-muted">{t.biz.privacy}</p>
    </div>
  );
}
