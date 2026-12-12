"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { scoreHand, type ExtraPenaltyKind, type FinishType, type HandInput, type OpeningState } from "@/server/game-engine";
import type { Dictionary } from "@/i18n/dictionaries";
import type { HandSubmission, TableState } from "@/server/table/types";
import * as actions from "@/app/[lang]/t/[code]/actions";
import { Calculator } from "@/components/calc/Calculator";
import { useLive } from "@/lib/use-live";

type T = Dictionary["table"];
type S = Dictionary["score"];
const POLL_MS = 4000;
/** Met een werkende live-verbinding is verversen alleen nog een vangnet. */
const POLL_LIVE_MS = 30000;
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ""));
const NAME_KEY = "oqtime_guest_name";

const btn = "min-h-12 rounded-2xl px-5 font-bold disabled:opacity-50";
const primary = `${btn} bg-orange text-navy`;
const secondary = `${btn} bg-white text-ink ring-1 ring-black/10`;
const card = "rounded-3xl bg-white p-5 ring-1 ring-black/5";

export function TableApp({ code, lang, t, s, c }: { code: string; lang: string; t: T; s: S; c: Dictionary["calc"] }) {
  const [state, setState] = useState<TableState | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [wasParticipant, setWasParticipant] = useState(false);
  const [mode, setMode] = useState<"teams" | "solo">("teams");
  const [scoreEntry, setScoreEntry] = useState<"everyone" | "host">("everyone");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/t/${encodeURIComponent(code)}`, { cache: "no-store" });
      if (res.status === 404) {
        setNotFound(true);
        return;
      }
      if (!res.ok) throw new Error(String(res.status));
      const next = (await res.json()) as TableState;
      setOffline(false);
      setState(next);
      if (next.me.participantId && next.me.status === "accepted") setWasParticipant(true);
    } catch {
      setOffline(true);
    }
  }, [code]);

  // Realtime: direct opnieuw laden zodra iemand aan deze tafel (of de zaak) iets doet.
  const live = useLive(`t:${code}`, () => void load());
  const liveRef = useRef(live);
  useEffect(() => {
    liveRef.current = live;
  }, [live]);

  // Daarnaast verversen zolang de app zichtbaar is (vaak zonder live-verbinding, af en toe met); bij een vergrendelde telefoon stopt dat vanzelf.
  useEffect(() => {
    let stopped = false;
    const tick = async () => {
      if (stopped) return;
      if (document.visibilityState === "visible") await load();
      timer.current = setTimeout(tick, liveRef.current ? POLL_LIVE_MS : POLL_MS);
    };
    void tick();
    const onVisible = () => document.visibilityState === "visible" && void load();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      if (timer.current) clearTimeout(timer.current);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load]);

  const act = useCallback(
    async (fn: () => Promise<actions.TableActionResult>) => {
      setBusy(true);
      setError(null);
      try {
        const r = await fn();
        if (!r.ok) setError(r.error);
        await load();
        return r.ok;
      } catch {
        setError("unknown");
        return false;
      } finally {
        setBusy(false);
      }
    },
    [load],
  );

  if (notFound) return <Alert>{t.notFound}</Alert>;
  if (!state) return <p className="text-muted">…</p>;

  const header = (
    <div className="mb-5 text-center">
      <p className="text-sm font-semibold text-muted">{fill(t.at, { business: state.table.business, location: state.table.location })}</p>
      <h2 className="text-4xl font-extrabold text-navy">{fill(t.title, { label: state.table.label })}</h2>
    </div>
  );
  const banner = (
    <>
      {offline && <p className="mb-3 rounded-2xl bg-orange/10 px-4 py-2 text-sm">{t.offline}</p>}
      {error && (
        <p role="alert" className="mb-3 rounded-2xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-800">
          {t.errors[error as keyof T["errors"]] ?? t.errors.unknown}
        </p>
      )}
    </>
  );

  if (!state.table.active) return <>{header}<Alert>{t.closed}</Alert></>;

  const { session, me } = state;

  // Geen sessie: tafel vrij (of het spel is net beëindigd)
  if (!session) {
    if (state.table.blocked) return <>{header}<Alert>{t.blocked}</Alert></>;
    return (
      <>
        {header}
        {banner}
        {wasParticipant && <p role="status" className="mb-4 rounded-2xl bg-green-50 px-4 py-3 text-green-900">{t.ended}</p>}
        <NameAction
          t={t}
          lang={lang}
          state={state}
          title={wasParticipant ? t.newGame : t.startTitle}
          lead={t.free}
          button={t.start}
          busy={busy}
          showGameType
          onSubmit={(name) => act(() => actions.startSessionAction(code, name)).then((ok) => ok && setWasParticipant(false))}
        />
      </>
    );
  }

  // Wachtkamer
  if (session.status === "waiting") {
    const accepted = session.participants.filter((p) => p.status === "accepted");
    const pending = session.participants.filter((p) => p.status === "pending");
    if (!me.participantId) {
      return (
        <>
          {header}
          {banner}
          {me.status === "rejected" && <p role="status" className="mb-4 rounded-2xl bg-orange/10 px-4 py-3">{t.rejected}</p>}
          <NameAction t={t} lang={lang} state={state} title={t.waitingTitle} lead={t.waitingLead} button={t.join} busy={busy} onSubmit={(name) => act(() => actions.requestJoinAction(code, name))} />
        </>
      );
    }
    if (me.status === "pending") {
      return (
        <>
          {header}
          {banner}
          <div className={`${card} space-y-4 text-center`}>
            <p role="status" className="text-lg font-semibold">{t.waitingApproval}</p>
            <button className={secondary} disabled={busy} onClick={() => act(() => actions.leaveSessionAction(code))}>{t.leave}</button>
          </div>
        </>
      );
    }
    const count = accepted.length;
    const effectiveMode = count === 4 ? mode : "solo";
    const label = (i: number) => (count === 4 && effectiveMode === "teams" ? (i % 2 === 0 ? t.teamA : t.teamB) : fill(t.seat, { n: i + 1 }));
    return (
      <>
        {header}
        {banner}
        <section className={`${card} space-y-4`} aria-labelledby="wait-h">
          <div>
            <h3 id="wait-h" className="text-xl font-extrabold">{t.waitingTitle}</h3>
            <p className="text-muted">{t.waitingLead}</p>
          </div>
          <div>
            <h4 className="mb-2 font-bold">
              {t.players} · {fill(t.playersRange, { n: count })}
            </h4>
            <ol className="space-y-2">
              {accepted.map((p, i) => (
                <li key={p.id} className="flex items-center justify-between gap-2 rounded-2xl bg-surface px-3 py-2">
                  <span>
                    <span className="mr-2 inline-block min-w-14 rounded-full bg-purple/10 px-2 text-center text-xs font-bold text-purple">{label(i)}</span>
                    <span className="font-semibold">{p.name}</span>{" "}
                    <span className="text-xs text-muted">
                      {[p.isHost && t.host, p.guest && t.guest, p.isMe && t.you].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  {me.isHost && (
                    <span className="flex gap-1">
                      <button aria-label="↑" className="h-10 w-10 rounded-xl ring-1 ring-black/10 disabled:opacity-30" disabled={busy || i === 0} onClick={() => act(() => actions.moveSeatAction(code, p.id, -1))}>↑</button>
                      <button aria-label="↓" className="h-10 w-10 rounded-xl ring-1 ring-black/10 disabled:opacity-30" disabled={busy || i === accepted.length - 1} onClick={() => act(() => actions.moveSeatAction(code, p.id, 1))}>↓</button>
                    </span>
                  )}
                </li>
              ))}
            </ol>
            {count === 4 && effectiveMode === "teams" && <p className="mt-2 text-xs text-muted">{t.teamsHint}</p>}
          </div>
          {me.isHost && count === 4 && (
            <fieldset>
              <legend className="mb-1 text-sm font-bold">{t.modeTitle}</legend>
              <div className="grid grid-cols-2 gap-2">
                {(["teams", "solo"] as const).map((m) => (
                  <label key={m} className={`flex min-h-12 cursor-pointer items-center justify-center rounded-xl px-2 text-center text-sm font-bold ring-1 ${mode === m ? "bg-navy text-white ring-navy" : "bg-white ring-black/10"}`}>
                    <input type="radio" name="mode" value={m} checked={mode === m} onChange={() => setMode(m)} className="sr-only" />
                    {m === "teams" ? t.modeTeams : t.modeSolo}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          {me.isHost && pending.length > 0 && (
            <div>
              <h4 className="mb-2 font-bold">{t.pending}</h4>
              <ul className="space-y-2">
                {pending.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-orange/10 px-3 py-2">
                    <span className="font-semibold">
                      {p.name} {p.guest && <span className="text-xs font-normal text-muted">· {t.guest}</span>}
                    </span>
                    <span className="flex gap-2">
                      <button className="min-h-11 rounded-xl bg-navy px-4 font-bold text-white disabled:opacity-50" disabled={busy || count >= session.maxPlayers} onClick={() => act(() => actions.decideJoinAction(code, p.id, true))}>{t.accept}</button>
                      <button className="min-h-11 rounded-xl px-4 font-semibold ring-1 ring-black/10" disabled={busy} onClick={() => act(() => actions.decideJoinAction(code, p.id, false))}>{t.reject}</button>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {me.isHost && (
            <fieldset>
              <legend className="mb-1 text-sm font-bold">{t.entryTitle}</legend>
              <div className="grid grid-cols-2 gap-2">
                {(["everyone", "host"] as const).map((e) => (
                  <label key={e} className={`flex min-h-12 cursor-pointer items-center justify-center rounded-xl px-2 text-center text-sm font-bold ring-1 ${scoreEntry === e ? "bg-navy text-white ring-navy" : "bg-white ring-black/10"}`}>
                    <input type="radio" name="scoreEntry" value={e} checked={scoreEntry === e} onChange={() => setScoreEntry(e)} className="sr-only" />
                    {e === "everyone" ? t.entryEveryone : t.entryHost}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          <div className="flex flex-wrap gap-2">
            {me.isHost && (
              <button className={primary} disabled={busy || count < session.minPlayers} onClick={() => act(() => actions.startGameAction(code, effectiveMode, scoreEntry))}>
                {t.startGame}
              </button>
            )}
            <button className={secondary} disabled={busy} onClick={() => act(() => actions.leaveSessionAction(code))}>{t.leave}</button>
          </div>
          {count < session.minPlayers && <p className="text-sm text-muted">{fill(t.needMore, { n: session.minPlayers - count })}</p>}
          {count === 3 && <p className="text-sm text-muted">{t.canStart3}</p>}
        </section>
      </>
    );
  }

  // Spel bezig, ik speel mee
  if (me.participantId && me.status === "accepted" && state.game) {
    return (
      <>
        {header}
        {banner}
        {state.takeover && !state.takeover.mine && state.takeover.status === "open" && (
          <div role="alert" className="mb-4 space-y-2 rounded-2xl bg-purple/10 p-4">
            <p className="font-semibold text-purple">{fill(t.takeoverAlert, { name: state.takeover.requesterName })}</p>
            <button className="min-h-12 rounded-2xl bg-purple px-5 font-bold text-white" disabled={busy} onClick={() => act(() => actions.stillPlayingAction(code))}>{t.stillPlaying}</button>
          </div>
        )}
        <LiveScoreboard code={code} game={state.game} isHost={me.isHost} t={t} s={s} c={c} busy={busy} act={act} />
      </>
    );
  }

  // Spel bezig, ik speel niet mee: tafel bezet / overname
  const tk = state.takeover;
  return (
    <>
      {header}
      {banner}
      <section className={`${card} space-y-4`}>
        <h3 className="text-xl font-extrabold">{t.busyTitle}</h3>
        {tk?.mine && tk.status === "open" && (
          <>
            <p role="status">{fill(t.takeoverSent, { time: new Date(tk.respondBy).toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit" }) })}</p>
            <button className={primary} disabled={busy || !tk.canClaim} onClick={() => act(() => actions.claimTakeoverAction(code))}>{t.takeoverClaim}</button>
          </>
        )}
        {tk?.mine && tk.status === "still_playing" && <p role="status">{t.takeoverRejected}</p>}
        {!tk?.mine && state.takeoverBlocked === "recentActivity" && <p>{t.takeoverRecent}</p>}
        {!tk?.mine && state.takeoverBlocked === "cooldown" && <p>{t.takeoverCooldown}</p>}
        {!tk?.mine && state.canRequestTakeover && (
          <NameAction t={t} lang={lang} state={state} title={null} lead={t.busyLead} button={t.takeoverButton} busy={busy} onSubmit={(name) => act(() => actions.requestTakeoverAction(code, name))} />
        )}
      </section>
    </>
  );
}

function Alert({ children }: { children: React.ReactNode }) {
  return <p role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-red-800">{children}</p>;
}

/** Formulier met (voor gasten) een naamveld en één knop. Ingelogde spelers gebruiken hun accountnaam. */
function NameAction({
  t,
  lang,
  state,
  title,
  lead,
  button,
  busy,
  showGameType,
  onSubmit,
}: {
  t: T;
  lang: string;
  state: TableState;
  title: string | null;
  lead: string;
  button: string;
  busy: boolean;
  showGameType?: boolean;
  onSubmit: (name: string) => void;
}) {
  const [name, setName] = useState("");
  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- naam onthouden op dit toestel
      setName(localStorage.getItem(NAME_KEY) ?? "");
    } catch {}
  }, []);
  const content = (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        try {
          if (!state.me.loggedIn) localStorage.setItem(NAME_KEY, name);
        } catch {}
        onSubmit(name);
      }}
    >
      {title && <h3 className="text-xl font-extrabold">{title}</h3>}
      <p className="text-muted">{lead}</p>
      {showGameType && (
        <label className="block text-sm font-bold">
          {t.gameType}
          <select className="mt-1 block min-h-12 w-full rounded-xl border border-black/15 bg-white px-3 font-normal" defaultValue="okey101teams">
            <option value="okey101teams">{t.gameTypes.okey101teams}</option>
            <option value="okey101solo" disabled>{t.gameTypes.okey101solo}</option>
            <option value="okey" disabled>{t.gameTypes.okey}</option>
          </select>
        </label>
      )}
      {state.me.loggedIn ? (
        <p className="text-sm">
          {state.me.accountName}
        </p>
      ) : (
        <>
          <label className="block text-sm font-bold">
            {t.yourName}
            <input value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={40} autoComplete="nickname" className="mt-1 block min-h-12 w-full rounded-xl border border-black/15 bg-white px-3 text-base font-normal" />
          </label>
          <p className="text-xs text-muted">
            {t.guestHint}{" "}
            <a className="font-bold text-purple underline" href={`/${lang}/account/login`}>{t.loginInstead}</a>
          </p>
        </>
      )}
      <button type="submit" className={`${primary} w-full`} disabled={busy}>
        {button}
      </button>
    </form>
  );
  return title ? <section className={card}>{content}</section> : content;
}

// ── Scorebord tijdens het spel ─────────────────────────────────────────

type Game = NonNullable<TableState["game"]>;

function LiveScoreboard({
  code,
  game,
  isHost,
  t,
  s,
  c,
  busy,
  act,
}: {
  code: string;
  game: Game;
  isHost: boolean;
  t: T;
  s: S;
  c: Dictionary["calc"];
  busy: boolean;
  act: (fn: () => Promise<actions.TableActionResult>) => Promise<boolean>;
}) {
  const canEdit = game.scoreEntry === "everyone" || isHost;
  const [calcOpen, setCalcOpen] = useState(false);
  const [editing, setEditing] = useState<{ handId: string | null; revision: number | null; input: HandInput | null; label: string; extraHand?: boolean } | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const nameOf = (id: string) => game.players.find((p) => p.id === id)?.name ?? "?";
  const solo = game.mode === "solo";
  const shortName = (team: string) => (solo ? game.players.find((p) => p.team === team)?.name ?? team : team === "A" ? t.teamA : t.teamB);
  const teamName = (team: string) => {
    if (solo) return shortName(team);
    const names = game.players.filter((p) => p.team === team).map((p) => p.name).join(" & ");
    return `${shortName(team)} · ${names}`;
  };
  const current = game.hands.filter((h) => h.matchNo === game.currentMatch);
  const waitingForConfirm = game.confirmationRequired && game.hands.some((h) => !h.confirmedBy);
  const canAdd = !game.seriesComplete;

  if (calcOpen) {
    return (
      <section aria-labelledby="calc-h" className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 id="calc-h" className="text-xl font-extrabold">{c.title}</h3>
          <button className={secondary} onClick={() => setCalcOpen(false)}>{c.close}</button>
        </div>
        <Calculator t={c} openingMinimum={game.rules.openingMinimum} pairsToOpen={game.rules.pairsToOpen} camera={game.camera} />
      </section>
    );
  }

  if (editing) {
    return (
      <HandEditor
        game={game}
        t={t}
        s={s}
        busy={busy}
        title={editing.label}
        initial={editing.input}
        onCancel={() => setEditing(null)}
        onSave={async (sub) => {
          const ok = await act(() => actions.saveHandAction(code, { ...sub, handId: editing.handId, revision: editing.revision, extraHand: !!editing.extraHand }));
          if (ok) setEditing(null);
        }}
      />
    );
  }

  return (
    <section aria-labelledby="sb-h" className="space-y-4">
      <h3 id="sb-h" className="sr-only">{t.scoreboard}</h3>
      <div className={`grid gap-3 ${game.teamIds.length === 3 ? "grid-cols-3" : "grid-cols-2"}`}>
        {game.teamIds.map((team) => (
          <div key={team} className="rounded-3xl bg-navy p-4 text-white">
            <div className="truncate text-xs font-semibold text-white/75">{teamName(team)}</div>
            <div className="mt-1 text-4xl font-extrabold tabular-nums">{game.matchTotals[team] ?? 0}</div>
            <div className="text-xs text-white/60">{t.seriesWins}: {game.seriesWins[team] ?? 0}</div>
          </div>
        ))}
      </div>
      <p className="text-sm text-muted">
        {fill(t.match, { n: game.currentMatch })} · {fill(t.handOf, { n: game.handsInCurrentMatch, total: game.rules.handsPerMatch })}
        {game.extraHands > 0 && <> {fill(t.extraCount, { n: game.extraHands })}</>} · {t.lowestWins}
      </p>
      {game.seriesComplete && game.seriesWinner ? (
        <p className="rounded-2xl bg-purple/10 px-4 py-3 font-bold text-purple">{fill(t.seriesWon, { team: shortName(game.seriesWinner) })}</p>
      ) : game.matchComplete && game.matchWinner ? (
        <p className="rounded-2xl bg-purple/10 px-4 py-3 font-bold text-purple">{fill(t.matchWon, { team: shortName(game.matchWinner), n: game.currentMatch })}</p>
      ) : game.matchComplete && game.matchDraw ? (
        <div className="rounded-2xl bg-orange/10 px-4 py-3">
          <p className="font-bold">{fill(t.matchDraw, { n: game.currentMatch })}</p>
          {game.canPlayExtraHand && canEdit && (
            <>
              <p className="mt-1 text-sm">{t.drawChoice}</p>
              <button
                className="mt-2 min-h-12 rounded-2xl bg-orange px-5 font-bold text-white"
                disabled={busy || waitingForConfirm}
                onClick={() => setEditing({ handId: null, revision: null, input: null, label: t.extraHand, extraHand: true })}
              >
                {t.extraHand}
              </button>
            </>
          )}
        </div>
      ) : null}
      {solo && <p className="text-xs text-muted">{t.soloHint}</p>}

      <div className="overflow-hidden rounded-3xl bg-white ring-1 ring-black/5">
        {current.length === 0 ? (
          <p className="p-5 text-center text-muted">{t.noHands}</p>
        ) : (
          <ul>
            {current.map((h) => (
              <li key={h.id} className="border-b border-black/5 px-4 py-3 last:border-0">
                <div className="flex items-center justify-between gap-2">
                  <button className="font-semibold text-muted underline decoration-dotted underline-offset-4" aria-expanded={open === h.id} onClick={() => setOpen(open === h.id ? null : h.id)}>
                    #{h.handNo}
                  </button>
                  {h.input.voided && <span className="rounded-full bg-black/5 px-2 py-0.5 text-xs font-semibold text-muted">{s.voided}</span>}
                  {game.teamIds.map((team) => (
                    <span key={team} className="text-lg font-bold tabular-nums" title={shortName(team)}>
                      {h.result.teamTotals[team] ?? 0}
                    </span>
                  ))}
                  <span className="flex gap-1">
                    {!h.confirmedBy && !h.enteredByMe && (
                      <button className="min-h-10 rounded-xl bg-green-50 px-3 text-sm font-bold text-green-900 ring-1 ring-green-200" disabled={busy} onClick={() => act(() => actions.confirmHandAction(code, h.id))}>
                        {t.confirm}
                      </button>
                    )}
                    {canEdit && (
                      <button className="min-h-10 rounded-xl px-3 text-sm font-semibold text-purple ring-1 ring-black/10" disabled={busy} onClick={() => setEditing({ handId: h.id, revision: h.revision, input: h.input, label: fill(t.editHand, { n: h.handNo }) })}>
                        {t.edit}
                      </button>
                    )}
                  </span>
                </div>
                <p className="mt-1 text-xs text-muted">
                  {fill(t.enteredBy, { name: h.enteredBy })}
                  {h.confirmedBy && <> · <span className="text-green-800">{fill(t.confirmed, { name: h.confirmedBy })}</span></>}
                </p>
                {open === h.id && (
                  <ul className="mt-2 space-y-1 text-sm">
                    {h.result.players.map((p) => (
                      <li key={p.playerId}>
                        <span className="font-semibold">{nameOf(p.playerId)}</span>: {p.points} <span className="text-muted">— {p.breakdown.join("; ")}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {game.scoreEntry === "host" && (
        <div className="rounded-2xl bg-purple/10 px-4 py-3 text-sm">
          <p className="font-semibold text-purple">{isHost ? t.youEnter : fill(t.hostEnters, { name: game.hostName ?? "?" })}</p>
          {!isHost && game.hostAway && (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span>{fill(t.hostAway, { name: game.hostName ?? "?" })}</span>
              <button className="min-h-11 rounded-xl bg-purple px-4 font-bold text-white" disabled={busy} onClick={() => act(() => actions.claimHostAction(code))}>{t.claimHost}</button>
            </div>
          )}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {canAdd && canEdit && (
          <button className={primary} disabled={busy || waitingForConfirm} onClick={() => setEditing({ handId: null, revision: null, input: null, label: t.enterHand })}>
            {t.enterHand}
          </button>
        )}
        {game.calculator && (
          <button className={secondary} onClick={() => setCalcOpen(true)}>
            🧮 {c.open}
          </button>
        )}
        <button
          className={secondary}
          disabled={busy}
          onClick={() => {
            if (window.confirm(t.endConfirm)) void act(() => actions.endGameAction(code));
          }}
        >
          {t.endGame}
        </button>
      </div>
      {waitingForConfirm && <p className="text-sm font-semibold text-purple">{t.confirmFirstNote}</p>}
      <p className="text-xs text-muted">{t.phoneAway}</p>
    </section>
  );
}

const FINISH_TYPES: FinishType[] = ["normal", "okey", "devam", "elden", "eldenOkey", "eldenDevam"];
const STATES: OpeningState[] = ["opened", "pairs", "closed"];
const EXTRA_KINDS: ExtraPenaltyKind[] = ["invalidOpening", "sideTileReturned", "playableTileDiscarded", "okeyDiscarded"];

function HandEditor({
  game,
  t,
  s,
  busy,
  title,
  initial,
  onCancel,
  onSave,
}: {
  game: Game;
  t: T;
  s: S;
  busy: boolean;
  title: string;
  initial: HandInput | null;
  onCancel: () => void;
  onSave: (sub: Omit<HandSubmission, "handId" | "revision">) => void;
}) {
  type FP = { state: OpeningState; handSum: string; okeyLeft: boolean };
  const [players, setPlayers] = useState<Record<string, FP>>(() =>
    Object.fromEntries(
      game.players.map((p) => {
        const ip = initial?.players.find((x) => x.playerId === p.id);
        return [p.id, { state: ip?.state ?? "opened", handSum: ip?.handSum ? String(ip.handSum) : "", okeyLeft: ip?.okeyLeft ?? false }];
      }),
    ),
  );
  const [finisher, setFinisher] = useState<string>(initial ? (initial.finisherId ?? "none") : "none");
  const [finishType, setFinishType] = useState<FinishType>(initial?.finishType ?? "normal");
  const [extras, setExtras] = useState<{ playerId: string; kind: ExtraPenaltyKind }[]>(initial?.extraPenalties?.map((e) => ({ ...e })) ?? []);
  const [voidWanted, setVoidWanted] = useState(!!initial?.voided);
  // Niet meetellen kan alleen als niemand uitging en niemand heeft geopend (en de regels het toestaan).
  const canVoid = game.rules.allowVoidHand && finisher === "none" && game.players.every((p) => players[p.id].state === "closed");
  const voided = canVoid && voidWanted;

  const submission = useMemo(
    () => ({
      finisherId: finisher === "none" ? null : finisher,
      finishType: finisher === "none" ? ("normal" as FinishType) : finishType,
      players: game.players.map((p) => ({ playerId: p.id, state: players[p.id].state, handSum: Math.max(0, Math.floor(Number(players[p.id].handSum) || 0)), okeyLeft: players[p.id].okeyLeft })),
      extraPenalties: extras,
      voided,
    }),
    [finisher, finishType, players, extras, game.players, voided],
  );
  const preview = useMemo(() => {
    try {
      return scoreHand(game.rules, {
        players: submission.players.map((p) => ({ ...p, teamId: game.players.find((g) => g.id === p.playerId)!.team })),
        finisherId: submission.finisherId,
        finishType: submission.finishType,
        extraPenalties: submission.extraPenalties,
        voided: submission.voided,
      });
    } catch {
      return null;
    }
  }, [submission, game]);

  return (
    <section aria-labelledby="he-h" className="space-y-4">
      <h3 id="he-h" className="text-xl font-extrabold">{title}</h3>
      <div className={card}>
        <label className="block text-sm font-bold" htmlFor="finisher">{s.finisher}</label>
        <select
          id="finisher"
          value={finisher}
          onChange={(e) => {
            const f = e.target.value;
            setFinisher(f);
            if (f !== "none" && players[f].state === "closed") setPlayers({ ...players, [f]: { ...players[f], state: "opened" } });
          }}
          className="mt-1 min-h-12 w-full rounded-xl border border-black/10 bg-white px-3"
        >
          {game.players.map((p) => (
            <option key={p.id} value={p.id}>{game.mode === "solo" ? p.name : `${p.name} (${p.team === "A" ? t.teamA : t.teamB})`}</option>
          ))}
          <option value="none">{s.nobody}</option>
        </select>
        <fieldset className="mt-4" disabled={finisher === "none"}>
          <legend className="text-sm font-bold">{s.finishType}</legend>
          <div className="mt-1 grid grid-cols-3 gap-2">
            {FINISH_TYPES.map((f) => (
              <label key={f} className={`flex min-h-11 cursor-pointer items-center justify-center rounded-xl px-2 text-center text-sm font-semibold ring-1 ${finishType === f && finisher !== "none" ? "bg-navy text-white ring-navy" : "bg-white ring-black/10"} ${finisher === "none" ? "opacity-40" : ""}`}>
                <input type="radio" name="finishType" value={f} checked={finishType === f} onChange={() => setFinishType(f)} className="sr-only" />
                {s.finishTypes[f]} ×{game.rules.finishMultipliers[f]}
              </label>
            ))}
          </div>
        </fieldset>
        {canVoid && (
          <label className="mt-4 flex min-h-12 items-center gap-3 rounded-2xl bg-orange/10 px-3 text-sm font-semibold">
            <input type="checkbox" checked={voidWanted} onChange={(e) => setVoidWanted(e.target.checked)} className="h-5 w-5" />
            {s.voidHand}
          </label>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {game.players.map((p) => {
          const fp = players[p.id];
          const isF = finisher === p.id;
          const pts = preview?.players.find((x) => x.playerId === p.id)?.points;
          const set = (patch: Partial<FP>) => setPlayers({ ...players, [p.id]: { ...fp, ...patch } });
          return (
            <fieldset key={p.id} className={`rounded-3xl bg-white p-4 ring-1 ${isF ? "ring-2 ring-purple" : "ring-black/5"}`}>
              <legend className="sr-only">{p.name}</legend>
              <div className="flex items-baseline justify-between gap-2">
                <span className="truncate font-bold">{p.name} {game.mode !== "solo" && <span className="text-xs font-normal text-muted">{p.team === "A" ? t.teamA : t.teamB}</span>}</span>
                <span className="text-lg font-extrabold tabular-nums" aria-live="polite">{pts ?? "–"}</span>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-1" role="radiogroup" aria-label={p.name}>
                {STATES.map((st) => (
                  <button key={st} type="button" role="radio" aria-checked={fp.state === st} disabled={isF && st === "closed"} onClick={() => set({ state: st })} className={`min-h-11 rounded-xl px-1 text-xs font-bold ring-1 disabled:opacity-30 ${fp.state === st ? "bg-navy text-white ring-navy" : "bg-white ring-black/10"}`}>
                    {s.state[st]}
                  </button>
                ))}
              </div>
              {!isF && (
                <div className="mt-3 flex items-center gap-3">
                  <label className="flex-1 text-xs font-semibold text-muted">
                    {s.handSum}
                    <input type="number" inputMode="numeric" min={0} value={fp.handSum} disabled={fp.state === "closed"} onChange={(e) => set({ handSum: e.target.value })} className="mt-1 block min-h-12 w-full rounded-xl border border-black/10 px-3 text-lg font-bold text-ink disabled:bg-surface" />
                  </label>
                  <label className="flex min-h-12 items-center gap-2 pt-4 text-sm font-semibold">
                    <input type="checkbox" checked={fp.okeyLeft} onChange={(e) => set({ okeyLeft: e.target.checked })} className="h-5 w-5" />
                    {s.okeyLeft}
                  </label>
                </div>
              )}
              {extras.map((e, idx) => ({ e, idx })).filter(({ e }) => e.playerId === p.id).map(({ e, idx }) => (
                <div key={idx} className="mt-2 flex items-center gap-2 text-sm">
                  <select aria-label={s.extra} value={e.kind} onChange={(ev) => setExtras(extras.map((x, j) => (j === idx ? { ...x, kind: ev.target.value as ExtraPenaltyKind } : x)))} className="min-h-11 flex-1 rounded-xl border border-black/10 bg-white px-2">
                    {EXTRA_KINDS.map((k) => <option key={k} value={k}>{s.extraKinds[k]} (+{game.rules.extraPenalties[k]})</option>)}
                  </select>
                  <button type="button" onClick={() => setExtras(extras.filter((_, j) => j !== idx))} className="min-h-11 rounded-xl px-3 font-semibold text-red-700 ring-1 ring-red-200">{s.remove}</button>
                </div>
              ))}
              <button type="button" onClick={() => setExtras([...extras, { playerId: p.id, kind: "playableTileDiscarded" }])} className="mt-2 text-sm font-semibold text-purple">{s.addExtra}</button>
            </fieldset>
          );
        })}
      </div>

      <div className="sticky bottom-0 -mx-4 border-t border-black/5 bg-surface/95 px-4 py-3 backdrop-blur">
        <p className="mb-2 text-sm font-semibold">
          {s.preview}:{" "}
          {game.teamIds
            .map((team) => `${game.mode === "solo" ? game.players.find((p) => p.team === team)?.name : team === "A" ? t.teamA : t.teamB} ${preview?.teamTotals[team] ?? "–"}`)
            .join(" · ")}
        </p>
        <div className="flex gap-2">
          <button className={`${primary} flex-1 text-lg`} disabled={busy || !preview} onClick={() => onSave(submission)}>{t.save}</button>
          <button className={secondary} disabled={busy} onClick={onCancel}>{t.cancel}</button>
        </div>
      </div>
    </section>
  );
}
