"use client";

import { useEffect, useMemo, useState } from "react";
import {
  scoreHand,
  scoreMatch,
  scoreSeries,
  type ExtraPenaltyKind,
  type FinishType,
  type HandInput,
  type HandResult,
  type MatchResult,
  type OpeningState,
  type RuleSet101,
} from "@/server/game-engine";
import type { Dictionary } from "@/i18n/dictionaries";
import {
  PLAYER_IDS,
  TEAM_OF,
  isStandardRules,
  loadState,
  newState,
  saveState,
  standardRules,
  type PlayerSlot,
  type ScoreboardState,
} from "./storage";
import { RulesEditor } from "./RulesEditor";

type T = Dictionary["score"];
type Tab = "board" | "hand" | "rules" | "setup";

const FINISH_TYPES: FinishType[] = ["normal", "okey", "devam", "elden", "eldenOkey", "eldenDevam"];
const STATES: OpeningState[] = ["opened", "pairs", "closed"];
const EXTRA_KINDS: ExtraPenaltyKind[] = ["invalidOpening", "sideTileReturned", "playableTileDiscarded", "okeyDiscarded"];

interface FormPlayer {
  state: OpeningState;
  handSum: string;
  okeyLeft: boolean;
}
interface HandForm {
  players: Record<PlayerSlot, FormPlayer>;
  finisher: PlayerSlot | "none";
  finishType: FinishType;
  extras: { playerId: PlayerSlot; kind: ExtraPenaltyKind }[];
}

const fill = (s: string, vars: Record<string, string | number>) =>
  s.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ""));

function emptyForm(): HandForm {
  const p = (): FormPlayer => ({ state: "opened", handSum: "", okeyLeft: false });
  return { players: { p1: p(), p2: p(), p3: p(), p4: p() }, finisher: "none", finishType: "normal", extras: [] };
}

function formToHand(form: HandForm): HandInput {
  return {
    players: PLAYER_IDS.map((id) => ({
      playerId: id,
      teamId: TEAM_OF[id],
      state: form.players[id].state,
      handSum: Math.max(0, Math.floor(Number(form.players[id].handSum) || 0)),
      okeyLeft: form.players[id].okeyLeft,
    })),
    finisherId: form.finisher === "none" ? null : form.finisher,
    finishType: form.finisher === "none" ? "normal" : form.finishType,
    extraPenalties: form.extras.map((e) => ({ ...e })),
  };
}

function handToForm(hand: HandInput): HandForm {
  const form = emptyForm();
  for (const p of hand.players) {
    form.players[p.playerId as PlayerSlot] = { state: p.state, handSum: p.handSum ? String(p.handSum) : "", okeyLeft: p.okeyLeft };
  }
  form.finisher = (hand.finisherId as PlayerSlot | null) ?? "none";
  form.finishType = hand.finishType;
  form.extras = (hand.extraPenalties ?? []).map((e) => ({ playerId: e.playerId as PlayerSlot, kind: e.kind }));
  return form;
}

function safe<R>(fn: () => R): { value: R; error: null } | { value: null; error: string } {
  try {
    return { value: fn(), error: null };
  } catch (e) {
    return { value: null, error: e instanceof Error ? e.message : String(e) };
  }
}

export function Scoreboard({ t, lang }: { t: T; lang: string }) {
  const [state, setState] = useState<ScoreboardState | null>(null);
  const [tab, setTab] = useState<Tab>("board");
  const [form, setForm] = useState<HandForm>(emptyForm);
  const [editing, setEditing] = useState<number | null>(null);
  const [openDetails, setOpenDetails] = useState<number | null>(null);

  // Laden uit de browser na de eerste weergave (localStorage bestaat niet op de server).
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- eenmalig laden uit localStorage
    setState(loadState() ?? newState(t.teamA, t.teamB, t.playerName));
  }, [t.teamA, t.teamB, t.playerName]);

  useEffect(() => {
    if (state) saveState(state);
  }, [state]);

  const currentHands = state ? state.matches[state.matches.length - 1] : [];

  const computed = useMemo(() => {
    if (!state) return null;
    return safe(() => {
      const matches: MatchResult[] = state.matches.map((m) => scoreMatch(state.rules, m));
      const series = scoreSeries(state.rules, matches, ["A", "B"]);
      return { matches, series };
    });
  }, [state]);

  const preview = useMemo(() => (state ? safe(() => scoreHand(state.rules, formToHand(form))) : null), [state, form]);

  if (!state) return <div className="p-8 text-center text-muted">…</div>;

  const current = computed?.value?.matches.at(-1);
  const series = computed?.value?.series;
  const name = (id: PlayerSlot) => state.playerNames[id] || id;
  const teamName = (team: string) => (team === "A" ? state.teamNames.A : state.teamNames.B);
  const matchFull = currentHands.length >= state.rules.handsPerMatch;

  const update = (fn: (s: ScoreboardState) => ScoreboardState) => setState((s) => (s ? fn(structuredClone(s)) : s));

  function saveHand() {
    if (!preview?.value) return;
    const hand = formToHand(form);
    update((s) => {
      const m = s.matches[s.matches.length - 1];
      if (editing === null) m.push(hand);
      else m[editing] = hand;
      return s;
    });
    setForm(emptyForm());
    setEditing(null);
    setTab("board");
  }

  function startEdit(i: number) {
    setForm(handToForm(currentHands[i]));
    setEditing(i);
    setTab("hand");
  }

  function deleteHand(i: number) {
    update((s) => {
      s.matches[s.matches.length - 1].splice(i, 1);
      return s;
    });
  }

  function newGame() {
    if (!window.confirm(t.newGameConfirm)) return;
    update((s) => ({ ...newState(s.teamNames.A, s.teamNames.B, t.playerName), playerNames: s.playerNames, rules: s.rules }));
    setForm(emptyForm());
    setEditing(null);
    setTab("board");
  }

  const tabs: Tab[] = ["board", "hand", "rules", "setup"];

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-24 pt-4">
      <p className="mb-4 rounded-2xl bg-orange/10 px-4 py-3 text-sm text-ink">{t.demo}</p>

      <nav className="sticky top-0 z-10 -mx-4 mb-5 grid grid-cols-4 gap-1 bg-surface/95 px-4 py-2 backdrop-blur" aria-label={t.title}>
        {tabs.map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            aria-current={tab === k ? "page" : undefined}
            className={`min-h-12 rounded-xl px-2 text-sm font-bold ${tab === k ? "bg-navy text-white" : "bg-white text-ink ring-1 ring-black/5"}`}
          >
            {k === "hand" && editing !== null ? fill(t.handTitle, { n: editing + 1 }) : t.tabs[k]}
          </button>
        ))}
      </nav>

      {computed?.error && (
        <p role="alert" className="mb-4 rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-800">
          {fill(t.error, { msg: computed.error })}
        </p>
      )}

      {tab === "board" && (
        <section aria-labelledby="board-h">
          <h2 id="board-h" className="sr-only">{t.tabs.board}</h2>
          <div className="grid grid-cols-2 gap-3">
            {(["A", "B"] as const).map((team) => (
              <div key={team} className="rounded-3xl bg-navy p-5 text-white">
                <div className="truncate text-sm font-semibold text-white/75">{teamName(team)}</div>
                <div className="mt-1 text-4xl font-extrabold tabular-nums">{current?.teamTotals[team] ?? 0}</div>
                <div className="mt-1 text-xs text-white/60">
                  {t.seriesWins}: {series?.matchWins[team] ?? 0}
                </div>
              </div>
            ))}
          </div>
          <p className="mt-3 text-sm text-muted">
            {t.match} {state.matches.length} · {fill(t.handOf, { n: Math.min(currentHands.length, state.rules.handsPerMatch), total: state.rules.handsPerMatch })} · {t.lowestWins}
          </p>

          {series?.complete && series.winnerTeamId ? (
            <p className="mt-4 rounded-2xl bg-purple/10 px-4 py-3 font-bold text-purple">{fill(t.seriesWon, { team: teamName(series.winnerTeamId) })}</p>
          ) : current?.complete ? (
            <div className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl bg-purple/10 px-4 py-3">
              <span className="font-bold text-purple">
                {current.draw ? t.matchDraw : fill(t.matchWon, { team: teamName(current.winnerTeamId ?? "") })}
              </span>
              <button
                type="button"
                className="min-h-11 rounded-xl bg-purple px-4 font-bold text-white"
                onClick={() => update((s) => ({ ...s, matches: [...s.matches, []] }))}
              >
                {t.nextMatch}
              </button>
            </div>
          ) : null}

          <div className="mt-5 overflow-hidden rounded-3xl bg-white ring-1 ring-black/5">
            {currentHands.length === 0 ? (
              <p className="p-6 text-center text-muted">{t.noHands}</p>
            ) : (
              <table className="w-full text-left">
                <thead className="bg-surface text-xs uppercase tracking-wide text-muted">
                  <tr>
                    <th scope="col" className="px-3 py-2">#</th>
                    <th scope="col" className="px-3 py-2 text-right">{state.teamNames.A}</th>
                    <th scope="col" className="px-3 py-2 text-right">{state.teamNames.B}</th>
                    <th scope="col" className="px-3 py-2"><span className="sr-only">{t.edit}</span></th>
                  </tr>
                </thead>
                <tbody>
                  {current?.hands.map((h: HandResult, i: number) => (
                    <HandRow
                      key={i}
                      i={i}
                      h={h}
                      hand={currentHands[i]}
                      t={t}
                      name={name}
                      open={openDetails === i}
                      onToggle={() => setOpenDetails(openDetails === i ? null : i)}
                      onEdit={() => startEdit(i)}
                      onDelete={() => deleteHand(i)}
                    />
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            {!current?.complete && (
              <button type="button" onClick={() => setTab("hand")} className="min-h-12 rounded-2xl bg-orange px-6 font-bold text-navy">
                {t.tabs.hand}
              </button>
            )}
            <button type="button" onClick={newGame} className="min-h-12 rounded-2xl px-6 font-semibold text-muted ring-1 ring-black/10">
              {t.newGame}
            </button>
            <a href={`/${lang}`} className="inline-flex min-h-12 items-center rounded-2xl px-6 font-semibold text-muted">
              {t.back}
            </a>
          </div>
        </section>
      )}

      {tab === "hand" && (
        <section aria-labelledby="hand-h">
          <h2 id="hand-h" className="mb-4 text-xl font-extrabold">
            {editing !== null ? fill(t.editingHand, { n: editing + 1 }) : fill(t.handTitle, { n: currentHands.length + 1 })}
          </h2>

          {matchFull && editing === null ? (
            <p className="rounded-2xl bg-purple/10 px-4 py-3 text-purple">{t.matchFull}</p>
          ) : (
            <>
              <div className="rounded-3xl bg-white p-4 ring-1 ring-black/5">
                <label className="block text-sm font-bold" htmlFor="finisher">{t.finisher}</label>
                <select
                  id="finisher"
                  value={form.finisher}
                  onChange={(e) => {
                    const finisher = e.target.value as PlayerSlot | "none";
                    const players = { ...form.players };
                    // Wie uitgaat heeft altijd geopend.
                    if (finisher !== "none" && players[finisher].state === "closed") {
                      players[finisher] = { ...players[finisher], state: "opened" };
                    }
                    setForm({ ...form, finisher, players });
                  }}
                  className="mt-1 min-h-12 w-full rounded-xl border border-black/10 bg-white px-3"
                >
                  {PLAYER_IDS.map((id) => (
                    <option key={id} value={id}>
                      {name(id)} ({teamName(TEAM_OF[id])})
                    </option>
                  ))}
                  <option value="none">{t.nobody}</option>
                </select>

                <fieldset className="mt-4" disabled={form.finisher === "none"}>
                  <legend className="text-sm font-bold">{t.finishType}</legend>
                  <div className="mt-1 grid grid-cols-3 gap-2">
                    {FINISH_TYPES.map((f) => (
                      <label
                        key={f}
                        className={`flex min-h-11 cursor-pointer items-center justify-center rounded-xl px-2 text-center text-sm font-semibold ring-1 ${
                          form.finishType === f && form.finisher !== "none" ? "bg-navy text-white ring-navy" : "bg-white ring-black/10"
                        } ${form.finisher === "none" ? "opacity-40" : ""}`}
                      >
                        <input
                          type="radio"
                          name="finishType"
                          value={f}
                          checked={form.finishType === f}
                          onChange={() => setForm({ ...form, finishType: f })}
                          className="sr-only"
                        />
                        {t.finishTypes[f]} ×{state.rules.finishMultipliers[f]}
                      </label>
                    ))}
                  </div>
                </fieldset>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {PLAYER_IDS.map((id) => {
                  const fp = form.players[id];
                  const isFinisher = form.finisher === id;
                  const pts = preview?.value?.players.find((p) => p.playerId === id)?.points;
                  const setP = (patch: Partial<FormPlayer>) => setForm({ ...form, players: { ...form.players, [id]: { ...fp, ...patch } } });
                  return (
                    <fieldset key={id} className={`rounded-3xl bg-white p-4 ring-1 ${isFinisher ? "ring-2 ring-purple" : "ring-black/5"}`}>
                      <legend className="sr-only">{name(id)}</legend>
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="truncate font-bold">
                          {name(id)} <span className="text-xs font-normal text-muted">{teamName(TEAM_OF[id])}</span>
                        </span>
                        <span className="shrink-0 text-lg font-extrabold tabular-nums" aria-live="polite">
                          {pts ?? "–"}
                          {isFinisher && <span className="ml-1 text-xs font-semibold text-purple">{t.finisherTag}</span>}
                        </span>
                      </div>
                      <div className="mt-3 grid grid-cols-3 gap-1" role="radiogroup" aria-label={name(id)}>
                        {STATES.map((s) => (
                          <button
                            key={s}
                            type="button"
                            role="radio"
                            aria-checked={fp.state === s}
                            disabled={isFinisher && s === "closed"}
                            onClick={() => setP({ state: s })}
                            className={`min-h-11 rounded-xl px-1 text-xs font-bold ring-1 disabled:opacity-30 ${
                              fp.state === s ? "bg-navy text-white ring-navy" : "bg-white ring-black/10"
                            }`}
                          >
                            {t.state[s]}
                          </button>
                        ))}
                      </div>
                      {!isFinisher && (
                        <div className="mt-3 flex items-center gap-3">
                          <label className="flex-1 text-xs font-semibold text-muted">
                            {t.handSum}
                            <input
                              type="number"
                              inputMode="numeric"
                              min={0}
                              value={fp.handSum}
                              disabled={fp.state === "closed"}
                              onChange={(e) => setP({ handSum: e.target.value })}
                              className="mt-1 block min-h-12 w-full rounded-xl border border-black/10 px-3 text-lg font-bold text-ink disabled:bg-surface"
                            />
                          </label>
                          <label className="flex min-h-12 items-center gap-2 pt-4 text-sm font-semibold">
                            <input type="checkbox" checked={fp.okeyLeft} onChange={(e) => setP({ okeyLeft: e.target.checked })} className="h-5 w-5" />
                            {t.okeyLeft}
                          </label>
                        </div>
                      )}
                      {form.extras
                        .map((e, idx) => ({ e, idx }))
                        .filter(({ e }) => e.playerId === id)
                        .map(({ e, idx }) => (
                          <div key={idx} className="mt-2 flex items-center gap-2 text-sm">
                            <select
                              value={e.kind}
                              aria-label={t.extra}
                              onChange={(ev) => {
                                const extras = [...form.extras];
                                extras[idx] = { ...e, kind: ev.target.value as ExtraPenaltyKind };
                                setForm({ ...form, extras });
                              }}
                              className="min-h-11 flex-1 rounded-xl border border-black/10 bg-white px-2"
                            >
                              {EXTRA_KINDS.map((k) => (
                                <option key={k} value={k}>
                                  {t.extraKinds[k]} (+{state.rules.extraPenalties[k]})
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() => setForm({ ...form, extras: form.extras.filter((_, j) => j !== idx) })}
                              className="min-h-11 rounded-xl px-3 font-semibold text-red-700 ring-1 ring-red-200"
                            >
                              {t.remove}
                            </button>
                          </div>
                        ))}
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, extras: [...form.extras, { playerId: id, kind: "playableTileDiscarded" }] })}
                        className="mt-2 text-sm font-semibold text-purple"
                      >
                        {t.addExtra}
                      </button>
                    </fieldset>
                  );
                })}
              </div>

              <div className="sticky bottom-[calc(3.5rem+env(safe-area-inset-bottom))] -mx-4 mt-4 border-t border-black/5 bg-surface/95 px-4 py-3 backdrop-blur">
                {preview?.error ? (
                  <p role="alert" className="mb-2 text-sm text-red-700">{fill(t.error, { msg: preview.error })}</p>
                ) : (
                  <p className="mb-2 text-sm font-semibold">
                    {t.preview}: {state.teamNames.A} {preview?.value?.teamTotals.A ?? 0} · {state.teamNames.B} {preview?.value?.teamTotals.B ?? 0}
                  </p>
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={saveHand}
                    disabled={!preview?.value}
                    className="min-h-14 flex-1 rounded-2xl bg-orange px-6 text-lg font-bold text-navy disabled:opacity-40"
                  >
                    {editing !== null ? t.saveEdit : t.save}
                  </button>
                  {editing !== null && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditing(null);
                        setForm(emptyForm());
                        setTab("board");
                      }}
                      className="min-h-14 rounded-2xl px-5 font-semibold ring-1 ring-black/10"
                    >
                      {t.cancel}
                    </button>
                  )}
                </div>
              </div>
            </>
          )}
        </section>
      )}

      {tab === "rules" && (
        <RulesEditor
          t={t}
          rules={state.rules}
          standard={isStandardRules(state.rules)}
          onChange={(rules: RuleSet101) => update((s) => ({ ...s, rules }))}
          onReset={() => update((s) => ({ ...s, rules: standardRules() }))}
        />
      )}

      {tab === "setup" && (
        <section aria-labelledby="setup-h" className="space-y-4">
          <h2 id="setup-h" className="text-xl font-extrabold">{t.setupTitle}</h2>
          {(["A", "B"] as const).map((team) => (
            <div key={team} className="rounded-3xl bg-white p-4 ring-1 ring-black/5">
              <label className="block text-sm font-bold">
                {t.teamName}
                <input
                  value={state.teamNames[team]}
                  onChange={(e) => update((s) => ({ ...s, teamNames: { ...s.teamNames, [team]: e.target.value } }))}
                  className="mt-1 block min-h-12 w-full rounded-xl border border-black/10 px-3 font-normal"
                />
              </label>
              <div className="mt-3 grid grid-cols-2 gap-3">
                {PLAYER_IDS.filter((id) => TEAM_OF[id] === team).map((id) => (
                  <label key={id} className="block text-xs font-semibold text-muted">
                    {t.playerName}
                    <input
                      value={state.playerNames[id]}
                      onChange={(e) => update((s) => ({ ...s, playerNames: { ...s.playerNames, [id]: e.target.value } }))}
                      className="mt-1 block min-h-12 w-full rounded-xl border border-black/10 px-3 text-base font-normal text-ink"
                    />
                  </label>
                ))}
              </div>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}

function HandRow({
  i,
  h,
  hand,
  t,
  name,
  open,
  onToggle,
  onEdit,
  onDelete,
}: {
  i: number;
  h: HandResult;
  hand: HandInput;
  t: T;
  name: (id: PlayerSlot) => string;
  open: boolean;
  onToggle: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <>
      <tr className="border-t border-black/5">
        <td className="px-3 py-3 font-semibold text-muted">
          <button type="button" onClick={onToggle} aria-expanded={open} className="underline decoration-dotted underline-offset-4">
            {i + 1}
          </button>
        </td>
        <td className="px-3 py-3 text-right text-lg font-bold tabular-nums">{h.teamTotals.A}</td>
        <td className="px-3 py-3 text-right text-lg font-bold tabular-nums">{h.teamTotals.B}</td>
        <td className="px-2 py-2 text-right">
          <div className="flex justify-end gap-1">
            <button type="button" onClick={onEdit} className="min-h-10 rounded-lg px-2 text-sm font-semibold text-purple">
              {t.edit}
            </button>
            <button type="button" onClick={onDelete} className="min-h-10 rounded-lg px-2 text-sm font-semibold text-red-700">
              {t.delete}
            </button>
          </div>
        </td>
      </tr>
      {open && (
        <tr className="bg-surface/60">
          <td colSpan={4} className="px-3 pb-3 pt-1 text-sm">
            <p className="mb-1 font-semibold">
              {hand.finisherId ? `${name(hand.finisherId as PlayerSlot)} · ${t.finishTypes[hand.finishType]}` : t.nobody}
            </p>
            <ul className="space-y-1">
              {h.players.map((p) => (
                <li key={p.playerId}>
                  <span className="font-semibold">{name(p.playerId as PlayerSlot)}</span>: {p.points} {t.points}
                  <span className="text-muted"> — {p.breakdown.join("; ")}</span>
                </li>
              ))}
            </ul>
          </td>
        </tr>
      )}
    </>
  );
}
