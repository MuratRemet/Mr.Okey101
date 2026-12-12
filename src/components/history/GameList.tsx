import Link from "next/link";
import type { Dictionary } from "@/i18n/dictionaries";
import type { GameListItem } from "@/server/history/service";

type T = Dictionary["history"];
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ""));

export function fmtDate(iso: string, lang: string, tz = "Europe/Amsterdam") {
  return new Date(iso).toLocaleString(lang, { dateStyle: "medium", timeStyle: "short", timeZone: tz });
}

/** Naam van een team of speler: bij solo de spelersnaam, bij teams "Team A (Ali & Veli)". */
export function sideName(g: Pick<GameListItem, "mode" | "players">, team: string, t: T) {
  const names = g.players.filter((p) => p.team === team).map((p) => p.name);
  return g.mode === "solo" ? names.join(" & ") || team : `${fill(t.team, { team })} (${names.join(" & ")})`;
}

export function GameList({ games, t, lang, tz }: { games: GameListItem[]; t: T; lang: string; tz?: string }) {
  if (!games.length) return <p className="text-muted">{t.none}</p>;
  return (
    <ul className="space-y-3">
      {games.map((g) => {
        const teams = [...new Set(g.players.map((p) => p.team))];
        const outcome =
          g.status === "active" ? t.active : !g.totals ? t.noScores : g.winnerTeamId === null ? t.noWinner : g.myTeam ? (g.winnerTeamId === g.myTeam ? t.won : t.lost) : fill(t.winner, { name: sideName(g, g.winnerTeamId, t) });
        const tone = g.status === "active" ? "bg-orange/15 text-ink" : g.myTeam && g.winnerTeamId === g.myTeam ? "bg-green-100 text-green-900" : g.myTeam && g.winnerTeamId && g.winnerTeamId !== g.myTeam ? "bg-red-100 text-red-900" : "bg-black/5 text-ink";
        return (
          <li key={g.id}>
            <Link href={`/${lang}/games/${g.id}`} className="block rounded-3xl bg-white p-4 ring-1 ring-black/5 hover:ring-purple">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-bold">
                  {g.businessName} · {fill(t.table, { label: g.tableLabel })}
                </p>
                <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${tone}`}>{outcome}</span>
              </div>
              <p className="text-xs text-muted">
                {fmtDate(g.startedAt, lang, tz)} · {fill(t.hands, { n: g.hands })}
              </p>
              <ul className="mt-2 space-y-0.5 text-sm">
                {teams.map((team) => (
                  <li key={team} className="flex justify-between gap-2">
                    <span className={`truncate ${g.winnerTeamId === team ? "font-bold" : ""}`}>
                      {g.winnerTeamId === team && "🏆 "}
                      {sideName(g, team, t)}
                    </span>
                    <span className="font-bold tabular-nums">{g.totals?.[team] ?? "–"}</span>
                  </li>
                ))}
              </ul>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** Eenvoudige staafjes zonder grafiekbibliotheek. */
export function Bars({ values, labels, title }: { values: number[]; labels: string[]; title: string }) {
  const max = Math.max(1, ...values);
  return (
    <figure>
      <figcaption className="mb-2 text-sm font-bold">{title}</figcaption>
      <div className="flex h-28 items-end gap-0.5" role="img" aria-label={`${title}: ${labels.map((l, i) => `${l} ${values[i]}`).join(", ")}`}>
        {values.map((v, i) => (
          <div key={i} className="flex flex-1 flex-col items-center justify-end">
            <div className="w-full rounded-t bg-purple" style={{ height: `${(v / max) * 100}%`, minHeight: v ? 3 : 0 }} title={`${labels[i]}: ${v}`} />
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-0.5 text-[10px] text-muted">
        {labels.map((l, i) => (
          <span key={i} className="flex-1 text-center">{l}</span>
        ))}
      </div>
    </figure>
  );
}
