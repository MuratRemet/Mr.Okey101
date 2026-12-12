"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Dictionary } from "@/i18n/dictionaries";
import { tryEvaluate } from "@/lib/calc-expr";
import { result, teamOf, type FreeGameRecord } from "@/lib/free-stats";
import { exportGame } from "./export";
import { FreePlayers, FreeHistory, loadPlayers, savePlayers, loadHistory, saveHistory, type SavedPlayer } from "./FreeExtras";

// Vrij scorebord (MP2 §7–9, §18): 2, 3 of 4 spelers of 2 teams van 2, vrije puntentelling per ronde,
// rekenmachine bij elke cel met Okey-sneltoetsen, ongedaan maken, automatisch opslaan op het toestel, exporteren en delen.
// Werkt ook zonder internet (alles staat op het toestel).

type T = Dictionary["free"];
type Mode = "solo" | "pairs";
interface Game {
  mode: Mode;
  players: { name: string; color: string }[];
  teams: [string, string];
  rounds: (number | null)[][];
  lowestWins: boolean;
  startedAt: string;
}
const STORE = "oqtime_free_v1";
const SHORTCUTS_STORE = "oqtime_free_shortcuts_v1";
const COLORS = ["#7c3aed", "#f08c00", "#0f8b8d", "#d62828"];
const DEFAULT_SHORTCUTS = ["+10", "+20", "+50", "+100", "+101", "+202", "-101", "×2", "×4"];
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ""));

// In paren: speler 1+3 = team A, 2+4 = team B (zoals ze tegenover elkaar zitten); zie teamOf in free-stats.

export function FreeScoreboard({ t }: { t: T }) {
  const [tab, setTab] = useState<"game" | "players" | "history">("game");
  const [resume, setResume] = useState<FreeGameRecord | null>(null);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-1 rounded-2xl bg-black/5 p-1 print:hidden" role="tablist">
        {(["game", "players", "history"] as const).map((k) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`min-h-11 rounded-xl text-sm font-bold ${tab === k ? "bg-white shadow-sm" : "text-muted"}`}>
            {t.tabs[k]}
          </button>
        ))}
      </div>
      {tab === "game" && <FreeGame t={t} resume={resume} onResumed={() => setResume(null)} />}
      {tab === "players" && <FreePlayers t={t} />}
      {tab === "history" && (
        <FreeHistory
          t={t}
          onResume={(g) => {
            setResume(g);
            setTab("game");
          }}
        />
      )}
    </div>
  );
}

function FreeGame({ t, resume, onResumed }: { t: T; resume: FreeGameRecord | null; onResumed: () => void }) {
  const [game, setGame] = useState<Game | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [history, setHistory] = useState<Game[]>([]);
  const [edit, setEdit] = useState<{ round: number; player: number } | null>(null);
  const [shortcuts, setShortcuts] = useState<string[]>(DEFAULT_SHORTCUTS);
  const bottom = useRef<HTMLDivElement>(null);

  // opslaan en hervatten op dit toestel
  useEffect(() => {
    try {
      const g = JSON.parse(localStorage.getItem(STORE) ?? "null");
      const sc = JSON.parse(localStorage.getItem(SHORTCUTS_STORE) ?? "null");
      /* eslint-disable react-hooks/set-state-in-effect -- eenmalig laden uit localStorage */
      if (resume) {
        const { id: _id, finishedAt: _f, ...rest } = resume;
        void _id;
        void _f;
        setGame(rest);
        saveHistory(loadHistory().filter((h) => h.id !== resume.id)); // verder spelen = weer een lopend spel
        onResumed();
      } else if (g?.players?.length) setGame(g);
      if (Array.isArray(sc) && sc.length) setShortcuts(sc);
      /* eslint-enable react-hooks/set-state-in-effect */
    } catch {}
    setLoaded(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- alleen bij openen
  }, []);
  useEffect(() => {
    if (!loaded) return;
    try {
      if (game) localStorage.setItem(STORE, JSON.stringify(game));
      else localStorage.removeItem(STORE);
    } catch {}
  }, [game, loaded]);

  /** Elke wijziging via hier: zo werkt 'ongedaan maken'. */
  const change = (fn: (g: Game) => Game) => {
    if (!game) return;
    setHistory((h) => [...h.slice(-49), game]);
    setGame(fn(game));
  };
  const undo = () => {
    const prev = history.at(-1);
    if (!prev) return;
    setHistory((h) => h.slice(0, -1));
    setGame(prev);
  };

  if (!loaded) return null;
  if (!game)
    return (
      <Setup
        t={t}
        onStart={(g) => {
          // spelers onthouden voor de volgende keer (zelfde naam = zelfde speler)
          const saved = loadPlayers();
          for (const p of g.players) if (!saved.some((x) => x.name.trim().toLowerCase() === p.name.trim().toLowerCase())) saved.push({ name: p.name.trim(), color: p.color, avatar: "🙂" });
          savePlayers(saved);
          setHistory([]);
          setGame(g);
        }}
      />
    );

  const { perPlayer, perTeam } = result(game);
  const scores = game.mode === "pairs" ? perTeam : perPlayer;
  const anyScore = game.rounds.some((r) => r.some((v) => v !== null));
  const best = anyScore ? (game.lowestWins ? Math.min(...scores) : Math.max(...scores)) : null;
  const leaders = best === null ? [] : scores.map((v, i) => (v === best ? i : -1)).filter((i) => i >= 0);
  const isLeader = (p: number) => (game.mode === "pairs" ? leaders.includes(teamOf(p)) : leaders.includes(p));

  const addRound = () => {
    change((g) => ({ ...g, rounds: [...g.rounds, g.players.map(() => null)] }));
    setTimeout(() => bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" }), 50);
  };
  const setCell = (round: number, player: number, v: number | null) =>
    change((g) => ({ ...g, rounds: g.rounds.map((r, i) => (i === round ? r.map((x, j) => (j === player ? v : x)) : r)) }));

  const csv = () => {
    const head = ["Ronde", ...game.players.map((p) => p.name)];
    const rows = game.rounds.map((r, i) => [String(i + 1), ...r.map((v) => (v === null ? "" : String(v)))]);
    const tot = ["Totaal", ...perPlayer.map(String)];
    const extra = game.mode === "pairs" ? [[game.teams[0], String(perTeam[0])], [game.teams[1], String(perTeam[1])]] : [];
    return [head, ...rows, tot, ...extra].map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(";")).join("\r\n");
  };
  const summary = () => {
    const lines = (game.mode === "pairs" ? game.teams.map((n, i) => `${n}: ${perTeam[i]}`) : game.players.map((p, i) => `${p.name}: ${perPlayer[i]}`)).join("\n");
    const lead = leaders.map((i) => (game.mode === "pairs" ? game.teams[i] : game.players[i].name)).join(" & ");
    return `OQTime – ${fill(t.roundsN, { n: game.rounds.length })}\n${lines}${lead ? `\n🏆 ${lead}` : ""}`;
  };
  const download = () => {
    const blob = new Blob(["﻿" + csv()], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `oqtime-scorebord-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const share = async () => {
    const text = summary();
    if (navigator.share) await navigator.share({ title: "OQTime", text }).catch(() => {});
    else {
      await navigator.clipboard?.writeText(text).catch(() => {});
      window.alert(t.copied);
    }
  };

  const btn = "min-h-12 rounded-2xl px-4 font-bold";
  return (
    <div className="space-y-4 print:space-y-2">
      <div className="max-h-[65vh] overflow-auto rounded-3xl bg-white ring-1 ring-black/5 print:max-h-none">
        <table className="w-full border-separate border-spacing-0 text-center">
          <thead className="sticky top-0 z-10 bg-navy text-white">
            {game.mode === "pairs" && (
              <tr>
                <th />
                {[0, 1].map((tm) => (
                  <th key={tm} colSpan={2} className={`px-2 pt-2 text-xs font-bold ${leaders.includes(tm) ? "text-orange" : "text-white/80"}`}>
                    {leaders.includes(tm) && "👑 "}
                    {game.teams[tm]}
                  </th>
                ))}
              </tr>
            )}
            <tr>
              <th className="w-12 px-2 py-2 text-xs font-semibold text-white/70">{t.round}</th>
              {(game.mode === "pairs" ? [0, 2, 1, 3] : game.players.map((_, i) => i)).map((p) => (
                <th key={p} className="px-2 py-2 text-sm font-bold">
                  <span className="mr-1 inline-block h-2.5 w-2.5 rounded-full align-middle" style={{ background: game.players[p].color }} />
                  {game.mode === "solo" && isLeader(p) && "👑 "}
                  {game.players[p].name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {game.rounds.map((r, ri) => (
              <tr key={ri} className="odd:bg-black/[0.02]">
                <td className="border-b border-black/5 px-2 py-1">
                  <button
                    type="button"
                    className="min-h-11 w-full text-sm font-semibold text-muted"
                    aria-label={fill(t.deleteRound, { n: ri + 1 })}
                    onClick={() => window.confirm(fill(t.deleteRoundConfirm, { n: ri + 1 })) && change((g) => ({ ...g, rounds: g.rounds.filter((_, i) => i !== ri) }))}
                  >
                    {ri + 1}
                  </button>
                </td>
                {(game.mode === "pairs" ? [0, 2, 1, 3] : game.players.map((_, i) => i)).map((p) => (
                  <td key={p} className="border-b border-black/5 px-1 py-1">
                    <button
                      type="button"
                      onClick={() => setEdit({ round: ri, player: p })}
                      className={`min-h-11 w-full rounded-xl text-lg font-bold tabular-nums ring-1 ring-black/5 ${r[p] === null ? "text-black/25" : r[p]! < 0 ? "text-red-700" : "text-ink"}`}
                      aria-label={`${game.players[p].name}, ${t.round} ${ri + 1}: ${r[p] === null ? t.empty : r[p]}`}
                    >
                      {r[p] === null ? "–" : r[p]}
                    </button>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          <tfoot className="sticky bottom-0 bg-surface">
            <tr className="font-extrabold">
              <td className="px-2 py-2 text-xs text-muted">{t.total}</td>
              {(game.mode === "pairs" ? [0, 2, 1, 3] : game.players.map((_, i) => i)).map((p) => (
                <td key={p} className={`px-2 py-2 text-xl tabular-nums ${isLeader(p) ? "text-purple" : ""}`}>{perPlayer[p]}</td>
              ))}
            </tr>
            {game.mode === "pairs" && (
              <tr className="font-extrabold">
                <td className="px-2 pb-2 text-xs text-muted">{t.team}</td>
                {[0, 1].map((tm) => (
                  <td key={tm} colSpan={2} className={`px-2 pb-2 text-2xl tabular-nums ${leaders.includes(tm) ? "text-purple" : ""}`}>{perTeam[tm]}</td>
                ))}
              </tr>
            )}
          </tfoot>
        </table>
        <div ref={bottom} />
      </div>
      {game.rounds.length === 0 && <p className="text-center text-muted">{t.noRounds}</p>}
      <p className="text-center text-xs text-muted print:hidden">{game.lowestWins ? t.lowestWinsNote : t.highestWinsNote} · {t.tapCell}</p>

      <div className="flex flex-wrap gap-2 print:hidden">
        <button type="button" onClick={addRound} className={`${btn} flex-1 bg-orange text-navy`}>+ {t.addRound}</button>
        <button type="button" onClick={undo} disabled={!history.length} className={`${btn} ring-1 ring-black/10 disabled:opacity-40`}>↶ {t.undo}</button>
      </div>
      <div className="flex flex-wrap gap-2 print:hidden">
        <button type="button" onClick={() => void share()} className={`${btn} ring-1 ring-black/10`}>📤 {t.share}</button>
        <button type="button" onClick={() => void exportGame(game, t, "png", true)} className={`${btn} ring-1 ring-black/10`}>🖼 {t.image}</button>
        <button type="button" onClick={() => void exportGame(game, t, "xlsx", false)} className={`${btn} ring-1 ring-black/10`}>📊 Excel</button>
        <button type="button" onClick={download} className={`${btn} ring-1 ring-black/10`}>⬇ CSV</button>
        <button type="button" onClick={() => window.print()} className={`${btn} ring-1 ring-black/10`}>🖨 {t.print}</button>
        <button
          type="button"
          disabled={!anyScore}
          onClick={() => {
            if (!window.confirm(t.finishConfirm)) return;
            saveHistory([{ ...game, id: crypto.randomUUID(), finishedAt: new Date().toISOString() }, ...loadHistory()].slice(0, 300));
            setGame(null);
          }}
          className={`${btn} bg-navy text-white disabled:opacity-40`}
        >
          🏁 {t.finish}
        </button>
        <button type="button" onClick={() => window.confirm(t.newGameConfirm) && setGame(null)} className={`${btn} text-red-700 ring-1 ring-red-200`}>{t.discard}</button>
      </div>
      <ShortcutSettings t={t} value={shortcuts} onChange={(v) => { setShortcuts(v); try { localStorage.setItem(SHORTCUTS_STORE, JSON.stringify(v)); } catch {} }} />

      {edit && (
        <CalcPad
          t={t}
          title={`${game.players[edit.player].name} · ${t.round} ${edit.round + 1}`}
          previous={game.rounds[edit.round]?.[edit.player] ?? null}
          shortcuts={shortcuts}
          onCancel={() => setEdit(null)}
          onConfirm={(v) => {
            setCell(edit.round, edit.player, v);
            setEdit(null);
          }}
        />
      )}
    </div>
  );
}

function Setup({ t, onStart }: { t: T; onStart: (g: Game) => void }) {
  const [saved] = useState<SavedPlayer[]>(() => (typeof window === "undefined" ? [] : loadPlayers()));
  const [count, setCount] = useState<2 | 3 | 4>(4);
  const [mode, setMode] = useState<Mode>("solo");
  const [names, setNames] = useState<string[]>(["", "", "", ""]);
  const [teams, setTeams] = useState<[string, string]>(["", ""]);
  const [lowestWins, setLowestWins] = useState(true);
  const n = mode === "pairs" ? 4 : count;
  const input = "mt-1 block min-h-12 w-full rounded-xl border border-black/15 bg-white px-3 text-base";
  return (
    <form
      className="space-y-4 rounded-3xl bg-white p-5 ring-1 ring-black/5"
      onSubmit={(e) => {
        e.preventDefault();
        onStart({
          mode,
          players: Array.from({ length: n }, (_, i) => {
            const name = names[i].trim() || fill(t.playerN, { n: i + 1 });
            const known = saved.find((x) => x.name.toLowerCase() === name.toLowerCase());
            return { name, color: known?.color ?? COLORS[i] };
          }),
          teams: [teams[0].trim() || `${t.team} A`, teams[1].trim() || `${t.team} B`],
          rounds: [],
          lowestWins,
          startedAt: new Date().toISOString(),
        });
      }}
    >
      <h2 className="text-xl font-extrabold">{t.newGame}</h2>
      <p className="text-sm text-muted">{t.lead}</p>
      <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label={t.players}>
        {([2, 3, 4] as const).map((c) => (
          <button key={c} type="button" role="radio" aria-checked={mode === "solo" && count === c} onClick={() => { setMode("solo"); setCount(c); }} className={`min-h-12 rounded-2xl font-bold ring-1 ${mode === "solo" && count === c ? "bg-navy text-white ring-navy" : "ring-black/10"}`}>
            {fill(t.nPlayers, { n: c })}
          </button>
        ))}
        <button type="button" role="radio" aria-checked={mode === "pairs"} onClick={() => setMode("pairs")} className={`min-h-12 rounded-2xl font-bold ring-1 ${mode === "pairs" ? "bg-navy text-white ring-navy" : "ring-black/10"}`}>
          {t.pairs}
        </button>
      </div>
      {mode === "pairs" && <p className="text-xs text-muted">{t.pairsHint}</p>}
      {saved.length > 0 && (
        <div>
          <p className="mb-1 text-sm font-bold">{t.pickPlayers}</p>
          <div className="flex flex-wrap gap-2">
            {saved.map((p) => {
              const seat = names.findIndex((x) => x.trim().toLowerCase() === p.name.toLowerCase());
              return (
                <button
                  key={p.name}
                  type="button"
                  aria-pressed={seat >= 0 && seat < n}
                  onClick={() => {
                    if (seat >= 0) setNames(names.map((x, j) => (j === seat ? "" : x)));
                    else {
                      const free = names.findIndex((x, j) => j < n && !x.trim());
                      if (free >= 0) setNames(names.map((x, j) => (j === free ? p.name : x)));
                    }
                  }}
                  className={`min-h-11 rounded-full px-3 text-sm font-bold ring-1 ${seat >= 0 && seat < n ? "bg-navy text-white ring-navy" : "ring-black/10"}`}
                >
                  <span className="mr-1">{p.avatar}</span>
                  <span className="mr-1 inline-block h-2.5 w-2.5 rounded-full align-middle" style={{ background: p.color }} />
                  {p.name}
                </button>
              );
            })}
          </div>
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        {Array.from({ length: n }, (_, i) => (
          <label key={i} className="block text-sm font-bold">
            <span className="mr-1 inline-block h-2.5 w-2.5 rounded-full" style={{ background: COLORS[i] }} />
            {fill(t.playerN, { n: i + 1 })}
            {mode === "pairs" && ` (${t.team} ${i % 2 === 0 ? "A" : "B"})`}
            <input value={names[i]} maxLength={20} onChange={(e) => setNames(names.map((x, j) => (j === i ? e.target.value : x)))} className={input} />
          </label>
        ))}
        {mode === "pairs" &&
          [0, 1].map((i) => (
            <label key={`t${i}`} className="block text-sm font-bold">
              {t.teamName} {i === 0 ? "A" : "B"}
              <input value={teams[i]} maxLength={20} onChange={(e) => setTeams(i === 0 ? [e.target.value, teams[1]] : [teams[0], e.target.value])} className={input} />
            </label>
          ))}
      </div>
      <label className="flex min-h-12 items-center gap-3 text-sm font-semibold">
        <input type="checkbox" checked={lowestWins} onChange={(e) => setLowestWins(e.target.checked)} className="h-6 w-6" />
        {t.lowestWins}
      </label>
      <button className="min-h-14 w-full rounded-2xl bg-orange text-lg font-bold text-navy">{t.start}</button>
    </form>
  );
}

function CalcPad({ t, title, previous, shortcuts, onCancel, onConfirm }: { t: T; title: string; previous: number | null; shortcuts: string[]; onCancel: () => void; onConfirm: (v: number | null) => void }) {
  const [expr, setExpr] = useState(previous === null ? "" : String(previous));
  const value = useMemo(() => tryEvaluate(expr), [expr]);
  const press = (k: string) => setExpr((e) => (e + k).slice(0, 120));
  const shortcut = (s: string) => {
    const m = s.replace(/\s/g, "").match(/^([+\-−×x*÷/])(\d{1,5})$/);
    if (!m) return;
    const op = m[1] === "−" ? "-" : m[1] === "x" || m[1] === "*" ? "×" : m[1];
    if (op === "×" || op === "÷") setExpr((e) => (e ? `(${e})${op}${m[2]}` : e));
    else setExpr((e) => (e ? `${e}${op}${m[2]}` : `${op === "-" ? "-" : ""}${m[2]}`));
  };
  const keys = ["7", "8", "9", "÷", "4", "5", "6", "×", "1", "2", "3", "−", "±", "0", "(", "+", "C", "⌫", ")", "="];
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" role="dialog" aria-modal="true" aria-label={title}>
      <div className="w-full max-w-md rounded-t-3xl bg-white p-4 sm:rounded-3xl">
        <div className="flex items-baseline justify-between">
          <h3 className="font-extrabold">{title}</h3>
          <span className="text-sm text-muted">{t.previous}: {previous === null ? "–" : previous}</span>
        </div>
        <div className="my-3 rounded-2xl bg-black/5 px-4 py-3 text-right">
          <div className="min-h-6 break-all font-mono text-sm text-muted">{expr || " "}</div>
          <div className="text-4xl font-extrabold tabular-nums" aria-live="polite">{value ?? (expr ? "?" : "–")}</div>
        </div>
        <div className="mb-2 flex flex-wrap gap-1.5">
          {shortcuts.map((s) => (
            <button key={s} type="button" onClick={() => shortcut(s)} className="min-h-10 rounded-xl bg-purple/10 px-3 text-sm font-bold text-purple">{s}</button>
          ))}
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {keys.map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => {
                if (k === "C") setExpr("");
                else if (k === "⌫") setExpr((e) => e.slice(0, -1));
                else if (k === "=") {
                  if (value !== null) setExpr(String(value));
                }
                else if (k === "±") setExpr((e) => (!e ? "-" : e.startsWith("-(") && e.endsWith(")") ? e.slice(2, -1) : `-(${e})`));
                else press(k);
              }}
              className={`min-h-14 rounded-2xl text-xl font-bold ${/\d/.test(k) ? "bg-[#fdf8ec] ring-1 ring-black/10" : k === "=" ? "bg-navy text-white" : "bg-black/5"}`}
            >
              {k}
            </button>
          ))}
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2">
          <button type="button" onClick={onCancel} className="min-h-12 rounded-2xl font-semibold ring-1 ring-black/10">{t.cancel}</button>
          <button type="button" onClick={() => onConfirm(null)} className="min-h-12 rounded-2xl font-semibold ring-1 ring-black/10">{t.clearCell}</button>
          <button type="button" disabled={value === null} onClick={() => onConfirm(value)} className="min-h-12 rounded-2xl bg-orange font-bold text-navy disabled:opacity-40">✓ {t.confirm}</button>
        </div>
      </div>
    </div>
  );
}

function ShortcutSettings({ t, value, onChange }: { t: T; value: string[]; onChange: (v: string[]) => void }) {
  const [text, setText] = useState(value.join(" "));
  return (
    <details className="rounded-3xl bg-white p-4 ring-1 ring-black/5 print:hidden">
      <summary className="cursor-pointer font-bold">{t.shortcuts}</summary>
      <p className="mt-2 text-sm text-muted">{t.shortcutsHint}</p>
      <div className="mt-2 flex gap-2">
        <input value={text} onChange={(e) => setText(e.target.value)} className="min-h-12 flex-1 rounded-xl border border-black/15 px-3" aria-label={t.shortcuts} />
        <button
          type="button"
          className="min-h-12 rounded-2xl bg-navy px-4 font-bold text-white"
          onClick={() => {
            const list = text.split(/[\s,;]+/).map((s) => s.trim()).filter((s) => /^[+\-−×x*÷/]\d{1,5}$/.test(s)).slice(0, 16);
            onChange(list.length ? list : DEFAULT_SHORTCUTS);
            setText((list.length ? list : DEFAULT_SHORTCUTS).join(" "));
          }}
        >
          {t.save}
        </button>
      </div>
    </details>
  );
}
