import type { Dictionary } from "@/i18n/dictionaries";
import type { FormState } from "@/app/[lang]/business/actions";
import type { MatchView, TournamentView } from "@/server/tournaments/service";
import { ResultForm } from "./ResultForm";

type T = Dictionary["tour"];

export const STATUS_CLS: Record<string, string> = {
  draft: "bg-black/5",
  open: "bg-green-100 text-green-900",
  running: "bg-orange/20",
  finished: "bg-purple/15 text-purple",
  cancelled: "bg-black/5 line-through text-muted",
};

/** Rondenaam: bij knock-out 'Finale', 'Halve finale' … ; bij competitie 'Ronde 3'. */
export function roundName(t: T, format: TournamentView["format"], round: number, total: number) {
  if (format === "league") return t.roundN.replace("{n}", String(round));
  const fromEnd = total - round;
  return fromEnd === 0 ? t.final : fromEnd === 1 ? t.semi : fromEnd === 2 ? t.quarter : t.roundN.replace("{n}", String(round));
}

function Side({ side, score, win, lowest }: { side: MatchView["a"]; score: number | null; win: boolean; lowest?: boolean }) {
  return (
    <div className={`flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 ${win ? "bg-green-50 font-extrabold text-green-900" : ""}`}>
      <span className={`truncate ${side ? "" : "italic text-muted"}`}>{side?.name ?? "…"}</span>
      <span className="tabular-nums" title={lowest ? "↓" : undefined}>
        {score ?? ""}
        {win && " 🏆"}
      </span>
    </div>
  );
}

export function Rounds({ v, t, staff }: { v: TournamentView; t: T; staff?: { action: (s: FormState, fd: FormData) => Promise<FormState>; errors: Record<string, string> } }) {
  const total = v.rounds.length;
  return (
    <div className={v.format === "knockout" ? "flex gap-3 overflow-x-auto pb-2" : "space-y-4"}>
      {v.rounds.map((r) => (
        <section key={r.round} className={v.format === "knockout" ? "w-64 shrink-0 space-y-2" : "space-y-2"} aria-label={roundName(t, v.format, r.round, total)}>
          <h4 className="font-extrabold">{roundName(t, v.format, r.round, total)}</h4>
          <ul className={v.format === "knockout" ? "flex h-full flex-col justify-around gap-2" : "grid gap-2 sm:grid-cols-2"}>
            {r.matches.map((m) => (
              <li key={m.id} className={`space-y-1 rounded-2xl bg-white p-2 text-sm ring-1 ${m.status === "done" ? "ring-black/5" : m.a && m.b ? "ring-orange/60" : "ring-black/5"}`}>
                {m.status === "bye" ? (
                  <p className="px-2 py-1.5">
                    {(m.a ?? m.b)?.name} <span className="text-muted">· {t.bye}</span>
                  </p>
                ) : (
                  <>
                    <Side side={m.a} score={m.scoreA} win={!!m.winner && m.winner === m.a?.id} />
                    <Side side={m.b} score={m.scoreB} win={!!m.winner && m.winner === m.b?.id} />
                    {m.status === "done" && !m.winner && <p className="px-2 text-xs font-semibold">{t.draw}</p>}
                    {m.table && <p className="px-2 text-xs text-muted">{t.tableN.replace("{t}", m.table)}</p>}
                    {staff && m.playable && m.a && m.b && (
                      <div className="border-t border-black/5 px-1 pt-2">
                        <ResultForm key={`${m.status}-${m.scoreA}-${m.scoreB}-${m.winner}`} action={staff.action} matchId={m.id} a={m.a.name} b={m.b.name} scoreA={m.scoreA} scoreB={m.scoreB} table={m.table} done={m.status === "done"} t={t.result} errors={staff.errors} />
                      </div>
                    )}
                  </>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

export function StandingsTable({ v, t }: { v: TournamentView; t: T }) {
  if (!v.standings) return null;
  return (
    <div className="overflow-x-auto rounded-3xl bg-white p-4 ring-1 ring-black/5">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-muted">
            <th className="py-1 pr-2">#</th>
            <th className="py-1 pr-2">{v.teamSize === 2 ? t.team : t.player}</th>
            <th className="py-1 pr-2 text-right">{t.st.p}</th>
            <th className="py-1 pr-2 text-right">{t.st.w}</th>
            <th className="py-1 pr-2 text-right">{t.st.d}</th>
            <th className="py-1 pr-2 text-right">{t.st.l}</th>
            <th className="py-1 pr-2 text-right">{t.st.diff}</th>
            <th className="py-1 text-right">{t.st.pts}</th>
          </tr>
        </thead>
        <tbody>
          {v.standings.map((s) => (
            <tr key={s.entryId} className="border-t border-black/5">
              <td className="py-2 pr-2 font-bold">{s.rank}</td>
              <td className="py-2 pr-2 font-semibold">{s.name}</td>
              <td className="py-2 pr-2 text-right tabular-nums">{s.played}</td>
              <td className="py-2 pr-2 text-right tabular-nums">{s.won}</td>
              <td className="py-2 pr-2 text-right tabular-nums">{s.drawn}</td>
              <td className="py-2 pr-2 text-right tabular-nums">{s.lost}</td>
              <td className="py-2 pr-2 text-right tabular-nums">{s.diff > 0 ? `+${s.diff}` : s.diff}</td>
              <td className="py-2 text-right text-base font-extrabold tabular-nums">{s.points}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-xs text-muted">{v.settings.lowestWins ? t.diffLowest : t.diffHighest}</p>
    </div>
  );
}
