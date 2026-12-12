import Link from "next/link";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { hasLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { PageShell } from "@/components/PageShell";
import { fmtDate, sideName } from "@/components/history/GameList";
import { getCurrentUser } from "@/server/auth/session";
import { AccessDenied } from "@/server/business/service";
import { getGameDetail } from "@/server/history/service";

export default function GamePage({ params }: PageProps<"/[lang]/games/[id]">) {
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
    <PageShell lang={lang} title={dict.history.gameTitle} narrow={false}>
      <Detail params={params} dict={dict} />
    </PageShell>
  );
}

const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ""));

async function Detail({ params, dict }: { params: Promise<{ lang: string; id: string }>; dict: Dictionary }) {
  const user = await getCurrentUser();
  const { lang, id } = await params;
  if (!user) redirect(`/${lang}/account/login?next=/${lang}/games/${id}`);
  let g;
  try {
    g = await getGameDetail(user.id, id);
  } catch (e) {
    if (e instanceof AccessDenied) notFound();
    throw e;
  }
  const t = dict.history;
  const teams = [...new Set(g.players.map((p) => p.team))];
  const matches = [...new Set(g.handList.map((h) => h.matchNo))];
  return (
    <div className="space-y-6">
      <Link href={`/${lang}/account/games`} className="text-sm font-semibold text-purple">← {t.myGames}</Link>
      <div>
        <h2 className="text-2xl font-extrabold">{g.businessName} · {fill(t.table, { label: g.tableLabel })}</h2>
        <p className="text-sm text-muted">{fmtDate(g.startedAt, lang)}{g.endedAt && ` – ${fmtDate(g.endedAt, lang)}`} · {fill(t.hands, { n: g.hands })}</p>
      </div>
      <div className={`grid gap-3 ${teams.length === 3 ? "grid-cols-3" : "grid-cols-2"}`}>
        {teams.map((team) => (
          <div key={team} className={`rounded-3xl p-4 ${g.winnerTeamId === team ? "bg-purple text-white" : "bg-navy text-white"}`}>
            <div className="truncate text-xs font-semibold text-white/75">{g.winnerTeamId === team && "🏆 "}{sideName(g, team, t)}</div>
            <div className="text-3xl font-extrabold tabular-nums">{g.totals?.[team] ?? "–"}</div>
          </div>
        ))}
      </div>
      <p className="text-sm font-semibold">
        {g.status === "active" ? t.active : !g.totals ? t.noScores : g.winnerTeamId ? fill(t.winner, { name: sideName(g, g.winnerTeamId, t) }) : t.noWinner}
      </p>
      {matches.map((m) => (
        <section key={m} className="overflow-hidden rounded-3xl bg-white ring-1 ring-black/5" aria-labelledby={`m-${m}`}>
          <h3 id={`m-${m}`} className="border-b border-black/5 px-4 py-3 font-extrabold">{fill(t.match, { n: m })}</h3>
          <ul>
            {g.handList.filter((h) => h.matchNo === m).map((h) => (
              <li key={h.handNo} className="border-b border-black/5 px-4 py-3 last:border-0">
                <details>
                  <summary className="flex cursor-pointer items-center justify-between gap-2">
                    <span className="font-semibold text-muted">#{h.handNo} {h.voided && <span className="ml-1 rounded-full bg-black/5 px-2 text-xs">{dict.score.voided}</span>}</span>
                    {teams.map((team) => <span key={team} className="font-bold tabular-nums">{h.teamTotals[team] ?? 0}</span>)}
                  </summary>
                  <ul className="mt-2 space-y-1 text-sm">
                    {h.players.map((p, i) => (
                      <li key={i}><span className="font-semibold">{p.name}</span>: {p.points} <span className="text-muted">— {p.breakdown.join("; ")}</span></li>
                    ))}
                  </ul>
                </details>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
