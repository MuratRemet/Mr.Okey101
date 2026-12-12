"use client";

import { useMemo, useRef, useState } from "react";
import type { Dictionary } from "@/i18n/dictionaries";
import { headToHead, perPeriod, playerStats, result, type FreeGameRecord } from "@/lib/free-stats";
import { exportGame } from "./export";

// Spelers, geschiedenis, statistieken en back-up voor het vrije scorebord (MP2 §13–16). Alles op dit toestel.

type T = Dictionary["free"];
export interface SavedPlayer {
  name: string;
  color: string;
  avatar: string;
}
const PLAYERS = "oqtime_free_players_v1";
const HISTORY = "oqtime_free_history_v1";
const CURRENT = "oqtime_free_v1";
const AVATARS = ["🙂", "😎", "🦁", "🐺", "🦅", "🐯", "⭐", "🔥", "🎯", "👑", "🍀", "☕"];
const COLORS = ["#7c3aed", "#f08c00", "#0f8b8d", "#d62828", "#12153d", "#16a34a", "#db2777", "#0284c7"];
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ""));

function read<V>(key: string, fallback: V): V {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? "null");
    return v ?? fallback;
  } catch {
    return fallback;
  }
}
function write(key: string, v: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {}
}
export const loadPlayers = (): SavedPlayer[] => read<SavedPlayer[]>(PLAYERS, []).filter((p) => p?.name);
export const savePlayers = (p: SavedPlayer[]) => write(PLAYERS, p.slice(0, 100));
export const loadHistory = (): FreeGameRecord[] => read<FreeGameRecord[]>(HISTORY, []).filter((g) => g?.players?.length);
export const saveHistory = (h: FreeGameRecord[]) => write(HISTORY, h.slice(0, 300));

const date = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
const minutes = (a: string, b: string) => Math.max(0, Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60000));

export function FreePlayers({ t }: { t: T }) {
  const [players, setPlayers] = useState<SavedPlayer[]>(() => loadPlayers());
  const [history, setHistory] = useState<FreeGameRecord[]>(() => loadHistory());
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [period, setPeriod] = useState<"week" | "month" | "year">("month");
  const [msg, setMsg] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const stats = useMemo(() => playerStats(history), [history]);
  const h2h = a && b && a !== b ? headToHead(history, a, b) : null;
  const periods = useMemo(() => perPeriod(history, period).slice(-12), [history, period]);
  const totalRounds = history.reduce((s, g) => s + g.rounds.length, 0);
  const update = (list: SavedPlayer[]) => {
    setPlayers(list);
    savePlayers(list);
  };
  const names = [...new Set([...players.map((p) => p.name), ...stats.map((s) => s.name)])];

  const backup = () => {
    const data = { app: "oqtime-free", version: 1, exportedAt: new Date().toISOString(), players, history, current: read(CURRENT, null) };
    const blob = new Blob([JSON.stringify(data, null, 1)], { type: "application/json" });
    const el = document.createElement("a");
    el.href = URL.createObjectURL(blob);
    el.download = `oqtime-backup-${new Date().toISOString().slice(0, 10)}.json`;
    el.click();
    URL.revokeObjectURL(el.href);
  };
  const restore = async (f: File) => {
    try {
      const data = JSON.parse(await f.text());
      if (data?.app !== "oqtime-free" || !Array.isArray(data.history) || !Array.isArray(data.players)) throw new Error("format");
      if (!window.confirm(fill(t.restoreConfirm, { games: data.history.length, players: data.players.length }))) return;
      // samenvoegen: niets van dit toestel gaat verloren
      const hist = [...history];
      for (const g of data.history as FreeGameRecord[]) if (g?.id && !hist.some((x) => x.id === g.id)) hist.push(g);
      hist.sort((x, y) => y.finishedAt.localeCompare(x.finishedAt));
      const pl = [...players];
      for (const p of data.players as SavedPlayer[]) if (p?.name && !pl.some((x) => x.name.toLowerCase() === p.name.toLowerCase())) pl.push(p);
      saveHistory(hist);
      update(pl);
      setHistory(hist);
      setMsg(t.restored);
    } catch {
      setMsg(t.restoreFailed);
    } finally {
      if (file.current) file.current.value = "";
    }
  };

  const card = "rounded-3xl bg-white p-4 ring-1 ring-black/5";
  return (
    <div className="space-y-4">
      <section className={card} aria-labelledby="pl-h">
        <h3 id="pl-h" className="mb-2 text-lg font-extrabold">{t.playersTitle}</h3>
        {players.length === 0 ? (
          <p className="text-sm text-muted">{t.noPlayers}</p>
        ) : (
          <ul className="space-y-2">
            {players.map((p, i) => (
              <li key={i} className="flex flex-wrap items-center gap-2">
                <select value={p.avatar} onChange={(e) => update(players.map((x, j) => (j === i ? { ...x, avatar: e.target.value } : x)))} aria-label={t.avatar} className="min-h-11 rounded-xl border border-black/10 bg-white px-1 text-xl">
                  {AVATARS.map((av) => (
                    <option key={av}>{av}</option>
                  ))}
                </select>
                <input
                  defaultValue={p.name}
                  maxLength={20}
                  onBlur={(e) => {
                    const v = e.target.value.trim();
                    if (v && v !== p.name && !players.some((x, j) => j !== i && x.name.toLowerCase() === v.toLowerCase())) update(players.map((x, j) => (j === i ? { ...x, name: v } : x)));
                    else e.target.value = p.name;
                  }}
                  aria-label={t.name}
                  className="min-h-11 flex-1 rounded-xl border border-black/10 px-3 font-semibold"
                />
                <span className="flex gap-1" role="radiogroup" aria-label={t.color}>
                  {COLORS.map((c) => (
                    <button key={c} type="button" role="radio" aria-checked={p.color === c} aria-label={c} onClick={() => update(players.map((x, j) => (j === i ? { ...x, color: c } : x)))} className={`h-7 w-7 rounded-full ${p.color === c ? "ring-2 ring-offset-2 ring-ink" : ""}`} style={{ background: c }} />
                  ))}
                </span>
                <button type="button" onClick={() => window.confirm(fill(t.removePlayer, { name: p.name })) && update(players.filter((_, j) => j !== i))} className="min-h-11 rounded-xl px-3 text-sm text-red-700 ring-1 ring-red-200" aria-label={fill(t.removePlayer, { name: p.name })}>
                  ✕
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-xs text-muted">{t.renameNote}</p>
      </section>

      <section className={card} aria-labelledby="st-h">
        <h3 id="st-h" className="mb-1 text-lg font-extrabold">{t.statsTitle}</h3>
        <p className="mb-2 text-sm text-muted">{fill(t.statsLead, { games: history.length, rounds: totalRounds })}</p>
        {stats.length === 0 ? (
          <p className="text-sm text-muted">{t.noHistory}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-muted">
                  <th className="py-1 pr-2 font-semibold">{t.name}</th>
                  <th className="py-1 pr-2 text-right font-semibold">{t.played}</th>
                  <th className="py-1 pr-2 text-right font-semibold">{t.won}</th>
                  <th className="py-1 pr-2 text-right font-semibold">%</th>
                  <th className="py-1 pr-2 text-right font-semibold">{t.avg}</th>
                  <th className="py-1 text-right font-semibold">{t.best}</th>
                </tr>
              </thead>
              <tbody>
                {stats.map((s, i) => (
                  <tr key={s.name} className="border-t border-black/5">
                    <td className="py-2 pr-2 font-bold">{i === 0 && s.wins > 0 && "🥇 "}{s.name}</td>
                    <td className="py-2 pr-2 text-right tabular-nums">{s.games}</td>
                    <td className="py-2 pr-2 text-right tabular-nums">{s.wins}</td>
                    <td className="py-2 pr-2 text-right tabular-nums">{s.winRate}</td>
                    <td className="py-2 pr-2 text-right tabular-nums">{s.avgScore}</td>
                    <td className="py-2 text-right tabular-nums">{s.best ?? "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {names.length >= 2 && (
        <section className={card} aria-labelledby="h2h-h">
          <h3 id="h2h-h" className="mb-2 text-lg font-extrabold">{t.headToHead}</h3>
          <div className="flex flex-wrap items-center gap-2">
            {[a, b].map((v, k) => (
              <select key={k} value={v} onChange={(e) => (k === 0 ? setA(e.target.value) : setB(e.target.value))} className="min-h-11 flex-1 rounded-xl border border-black/10 bg-white px-2" aria-label={`${t.name} ${k + 1}`}>
                <option value="">–</option>
                {names.map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            ))}
          </div>
          {h2h && <p className="mt-2 font-semibold">{h2h.games ? fill(t.h2hResult, { a, b, games: h2h.games, aw: h2h.aWins, bw: h2h.bWins }) : t.h2hNone}</p>}
        </section>
      )}

      {history.length > 0 && (
        <section className={card} aria-labelledby="per-h">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h3 id="per-h" className="text-lg font-extrabold">{t.perPeriod}</h3>
            <select value={period} onChange={(e) => setPeriod(e.target.value as "week")} className="min-h-10 rounded-xl border border-black/10 bg-white px-2 text-sm" aria-label={t.perPeriod}>
              <option value="week">{t.week}</option>
              <option value="month">{t.month}</option>
              <option value="year">{t.year}</option>
            </select>
          </div>
          <ul className="space-y-1">
            {periods.map(([k, n]) => (
              <li key={k} className="flex items-center gap-2 text-sm">
                <span className="w-20 shrink-0 tabular-nums text-muted">{k}</span>
                <span className="h-4 rounded bg-purple" style={{ width: `${(n / Math.max(...periods.map((x) => x[1]))) * 70}%` }} />
                <span className="font-bold tabular-nums">{n}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className={card} aria-labelledby="bk-h">
        <h3 id="bk-h" className="mb-1 text-lg font-extrabold">{t.backup}</h3>
        <p className="mb-2 text-sm text-muted">{t.backupLead}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={backup} className="min-h-12 rounded-2xl bg-navy px-4 font-bold text-white">⬇ {t.backupDownload}</button>
          <button type="button" onClick={() => file.current?.click()} className="min-h-12 rounded-2xl px-4 font-bold ring-1 ring-black/10">⬆ {t.backupRestore}</button>
          <input ref={file} type="file" accept="application/json,.json" className="hidden" onChange={(e) => e.target.files?.[0] && void restore(e.target.files[0])} />
        </div>
        {msg && <p role="status" className="mt-2 text-sm font-semibold">{msg}</p>}
      </section>
    </div>
  );
}

export function FreeHistory({ t, onResume }: { t: T; onResume: (g: FreeGameRecord) => void }) {
  const [history, setHistory] = useState<FreeGameRecord[]>(() => loadHistory());
  const [open, setOpen] = useState<string | null>(null);
  if (!history.length) return <p className="rounded-3xl bg-white p-4 text-muted ring-1 ring-black/5">{t.noHistory}</p>;
  return (
    <ul className="space-y-3">
      {history.map((g) => {
        const r = result(g);
        const sides = g.mode === "pairs" ? g.teams.map((n, i) => ({ name: n, score: r.perTeam[i] })) : g.players.map((p, i) => ({ name: p.name, score: r.perPlayer[i] }));
        const winner = r.draw ? t.draw : sides[r.winners[0]]?.name;
        return (
          <li key={g.id} className="rounded-3xl bg-white p-4 ring-1 ring-black/5">
            <button type="button" className="w-full text-left" aria-expanded={open === g.id} onClick={() => setOpen(open === g.id ? null : g.id)}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-bold">{date(g.finishedAt)}</span>
                <span className="text-xs text-muted">{fill(t.roundsN, { n: g.rounds.length })} · {fill(t.minutesN, { n: minutes(g.startedAt, g.finishedAt) })}</span>
              </div>
              <p className="text-sm">{sides.map((x) => `${x.name} ${x.score}`).join(" · ")}</p>
              <p className="text-sm font-semibold text-purple">🏆 {winner}</p>
            </button>
            {open === g.id && (
              <div className="mt-3 space-y-3">
                <div className="overflow-x-auto">
                  <table className="w-full text-center text-sm">
                    <thead>
                      <tr className="text-muted">
                        <th className="py-1">{t.round}</th>
                        {g.players.map((p, i) => (
                          <th key={i} className="py-1">{p.name}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {g.rounds.map((row, ri) => (
                        <tr key={ri} className="border-t border-black/5">
                          <td className="py-1 text-muted">{ri + 1}</td>
                          {row.map((v, j) => (
                            <td key={j} className="py-1 tabular-nums">{v ?? "–"}</td>
                          ))}
                        </tr>
                      ))}
                      <tr className="border-t-2 border-black/10 font-bold">
                        <td className="py-1">{t.total}</td>
                        {r.perPlayer.map((v, j) => (
                          <td key={j} className="py-1 tabular-nums">{v}</td>
                        ))}
                      </tr>
                    </tbody>
                  </table>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => void exportGame(g, t, "png", true)} className="min-h-11 rounded-xl px-4 font-bold ring-1 ring-black/10">🖼 {t.image}</button>
                  <button type="button" onClick={() => void exportGame(g, t, "xlsx", false)} className="min-h-11 rounded-xl px-4 font-bold ring-1 ring-black/10">📊 Excel</button>
                  <button type="button" onClick={() => window.confirm(t.resumeConfirm) && onResume(g)} className="min-h-11 rounded-xl bg-orange px-4 font-bold text-navy">▶ {t.resume}</button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!window.confirm(t.deleteGameConfirm)) return;
                      const h = history.filter((x) => x.id !== g.id);
                      saveHistory(h);
                      setHistory(h);
                    }}
                    className="min-h-11 rounded-xl px-4 text-red-700 ring-1 ring-red-200"
                  >
                    {t.deleteGame}
                  </button>
                </div>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
