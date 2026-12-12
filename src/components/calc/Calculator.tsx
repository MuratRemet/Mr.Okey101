"use client";

import { useEffect, useMemo, useState } from "react";
import { analyzeHand, COLORS, type Tile, type TileColor } from "@/server/game-engine/tiles";
import { CameraScan, type ScannedTile } from "./CameraScan";
import { LiveCamera } from "./LiveCamera";
import { useVisionModel } from "./useVisionModel";
import type { Dictionary } from "@/i18n/dictionaries";

type T = Dictionary["calc"];
const STORE = "oqtime_calc_hand_v2";
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ""));

export const TILE_TEXT: Record<TileColor, string> = {
  red: "text-[#d62828]",
  yellow: "text-[#c98a00]",
  blue: "text-[#1d4ed8]",
  black: "text-[#12153d]",
};

/** Eén Okey-steen als plaatje: getal in de kleur van de steen. */
export function TileChip({ color, number, joker, onClick, label, small }: { color: TileColor; number: number; joker?: boolean; onClick?: () => void; label?: string; small?: boolean }) {
  const cls = `inline-flex ${small ? "h-10 w-8 text-base" : "h-12 w-10 text-xl"} flex-col items-center justify-center rounded-lg bg-[#fdf8ec] font-extrabold shadow-sm ring-1 ring-black/15 ${TILE_TEXT[color]}`;
  const inner = (
    <>
      <span className="leading-none">{number}</span>
      {joker && <span className="text-[10px] leading-none text-purple">★</span>}
    </>
  );
  return onClick ? (
    <button type="button" onClick={onClick} aria-label={label} className={cls}>
      {inner}
    </button>
  ) : (
    <span className={cls} aria-label={label}>
      {inner}
    </span>
  );
}

const keyOf = (t: Tile) => `${t.color}-${t.number}`;
const same = (a: Tile | null, b: Tile) => !!a && a.color === b.color && a.number === b.number;
/** De okey is de steen boven de opengedraaide steen, zelfde kleur; na 13 komt 1. */
export const okeyFor = (indicator: Tile): Tile => ({ color: indicator.color, number: indicator.number === 13 ? 1 : indicator.number + 1 });

type Saved = { tiles: Tile[]; jokers: number; fakes: number; indicator: Tile | null; noOkey: boolean };

export function Calculator({ t, openingMinimum = 101, pairsToOpen = 5, camera }: { t: T; openingMinimum?: number; pairsToOpen?: number; camera?: boolean }) {
  const [tiles, setTiles] = useState<Tile[]>([]);
  const [jokers, setJokers] = useState(0); // echte okeys
  const [fakes, setFakes] = useState(0); // sahte okeys
  const [indicator, setIndicator] = useState<Tile | null>(null);
  const [noOkey, setNoOkey] = useState(false); // spelen zonder opengedraaide steen
  const [picking, setPicking] = useState(true);
  const [live, setLive] = useState(false);
  const model = useVisionModel(camera);

  // Hand onthouden op dit toestel (niet op de server).
  useEffect(() => {
    try {
      const raw = JSON.parse(localStorage.getItem(STORE) ?? "null") as Saved | null;
      if (raw && Array.isArray(raw.tiles)) {
        /* eslint-disable react-hooks/set-state-in-effect -- eenmalig laden uit localStorage */
        setTiles(raw.tiles);
        setJokers(Number(raw.jokers) || 0);
        setFakes(Number(raw.fakes) || 0);
        setIndicator(raw.indicator ?? null);
        setNoOkey(!!raw.noOkey);
        setPicking(!raw.indicator && !raw.noOkey);
        /* eslint-enable react-hooks/set-state-in-effect */
      }
    } catch {}
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(STORE, JSON.stringify({ tiles, jokers, fakes, indicator, noOkey } satisfies Saved));
    } catch {}
  }, [tiles, jokers, fakes, indicator, noOkey]);

  const okey = indicator ? okeyFor(indicator) : null;
  const okeyName = okey ? `${t.colors[okey.color]} ${okey.number}` : "";

  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const x of tiles) m.set(keyOf(x), (m.get(keyOf(x)) ?? 0) + 1);
    return m;
  }, [tiles]);
  const total = tiles.length + jokers + fakes;
  const full = total >= 22;

  // Sahte okeys tellen als de okey-steen zelf; echte okeys zijn jokers.
  const result = useMemo(() => {
    try {
      const all = okey ? [...tiles, ...Array.from({ length: fakes }, () => okey)] : tiles;
      return analyzeHand(all, jokers, { openingMinimum, pairsToOpen });
    } catch {
      return null;
    }
  }, [tiles, jokers, fakes, okey, openingMinimum, pairsToOpen]);

  /** Hoe vaak mag deze steen nog in de hand? */
  const maxOf = (tile: Tile) => (same(indicator, tile) ? 1 : 2); // één exemplaar ligt open op tafel
  const tapGrid = (tile: Tile) => {
    if (picking) {
      setIndicator(tile);
      setNoOkey(false);
      setPicking(false);
      setTiles([]);
      setJokers(0);
      setFakes(0);
      return;
    }
    if (full) return;
    if (same(okey, tile)) {
      if (jokers < 2) setJokers(jokers + 1);
      return;
    }
    if ((counts.get(keyOf(tile)) ?? 0) >= maxOf(tile)) return;
    setTiles([...tiles, tile]);
  };
  /** Herkende stenen van de camera in de hand zetten (vervangt de huidige hand). */
  const applyScan = (seen: ScannedTile[]) => {
    const next: Tile[] = [];
    const seenCount = new Map<string, number>();
    let j = 0;
    let f = 0;
    for (const s of seen) {
      if (next.length + j + f >= 22) break;
      if ("fake" in s) {
        if (okey) {
          if (f < 2) f++;
        } else if (j < 2) j++; // zonder opengedraaide steen telt een sahte okey als joker
        continue;
      }
      const tile = { color: s.color, number: s.number };
      if (same(okey, tile)) {
        if (j < 2) j++;
        continue;
      }
      const k = keyOf(tile);
      if ((seenCount.get(k) ?? 0) >= maxOf(tile)) continue;
      seenCount.set(k, (seenCount.get(k) ?? 0) + 1);
      next.push(tile);
    }
    setTiles(next);
    setJokers(j);
    setFakes(f);
  };
  const removeAt = (i: number) => setTiles(tiles.filter((_, j) => j !== i));
  const clearHand = () => {
    setTiles([]);
    setJokers(0);
    setFakes(0);
  };
  const sorted = tiles.map((x, i) => ({ x, i })).sort((a, b) => COLORS.indexOf(a.x.color) - COLORS.indexOf(b.x.color) || a.x.number - b.x.number);
  const pct = result ? Math.min(100, Math.round((result.points / Math.max(1, openingMinimum)) * 100)) : 0;
  const okeyBtn = "inline-flex h-12 w-10 items-center justify-center rounded-lg bg-[#fdf8ec] text-xl font-extrabold text-purple shadow-sm ring-1 ring-black/15";

  return (
    <div className="space-y-4">
      <p className="text-muted">{t.lead}</p>

      {/* Stap 1: opengedraaide steen → okey */}
      <section className="rounded-3xl bg-white p-4 ring-1 ring-black/5" aria-labelledby="ind-h">
        <h3 id="ind-h" className="font-extrabold">{t.indicatorTitle}</h3>
        {picking ? (
          <>
            <p className="mt-1 text-sm font-semibold text-purple">{t.indicatorPick}</p>
            <p className="text-sm text-muted">{t.indicatorHint}</p>
            <button
              type="button"
              className="mt-2 min-h-10 rounded-xl px-3 text-sm font-semibold ring-1 ring-black/10"
              onClick={() => {
                setNoOkey(true);
                setIndicator(null);
                setPicking(false);
                clearHand();
              }}
            >
              {t.skip}
            </button>
          </>
        ) : (
          <div className="mt-2 flex flex-wrap items-center gap-3">
            {indicator && okey ? (
              <>
                <TileChip color={indicator.color} number={indicator.number} label={`${t.colors[indicator.color]} ${indicator.number}`} />
                <span aria-hidden="true">→</span>
                <TileChip color={okey.color} number={okey.number} joker label={okeyName} />
                <span className="font-bold">{fill(t.okeyIs, { tile: okeyName })}</span>
              </>
            ) : (
              <span className="font-semibold text-muted">{t.skip}</span>
            )}
            <button type="button" className="ml-auto min-h-10 rounded-xl px-3 text-sm font-semibold ring-1 ring-black/10" onClick={() => setPicking(true)}>
              {t.change}
            </button>
          </div>
        )}
      </section>

      {!picking && <CameraScan t={t} enabled={camera} onTiles={applyScan} model={model} onLive={() => setLive(true)} />}
      {live && (
        <LiveCamera
          t={t}
          examples={model.examples}
          canonical={model.canonical}
          okey={okey}
          openingMinimum={openingMinimum}
          pairsToOpen={pairsToOpen}
          onApply={applyScan}
          onClose={() => setLive(false)}
        />
      )}

      {!picking && result && (
        <section className="grid gap-3 sm:grid-cols-2" aria-live="polite">
          <div className={`rounded-3xl p-4 ${result.canOpen ? "bg-green-50 ring-1 ring-green-200" : "bg-white ring-1 ring-black/5"}`}>
            <p className="text-sm font-semibold text-muted">{t.points}</p>
            <p className="text-4xl font-extrabold tabular-nums">
              {result.points} <span className="text-lg font-bold text-muted">/ {openingMinimum}</span>
            </p>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-black/10" aria-hidden="true">
              <div className={`h-full ${result.canOpen ? "bg-green-600" : "bg-orange"}`} style={{ width: `${pct}%` }} />
            </div>
            <p className={`mt-2 text-sm font-bold ${result.canOpen ? "text-green-800" : "text-ink"}`}>
              {result.canOpen ? t.canOpen : fill(t.short, { n: openingMinimum - result.points })}
            </p>
          </div>
          <div className={`rounded-3xl p-4 ${result.canOpenPairs ? "bg-green-50 ring-1 ring-green-200" : "bg-white ring-1 ring-black/5"}`}>
            <p className="text-sm font-semibold text-muted">{t.pairs}</p>
            <p className="text-4xl font-extrabold tabular-nums">
              {result.pairs} <span className="text-lg font-bold text-muted">/ {pairsToOpen}</span>
            </p>
            <p className={`mt-2 text-sm font-bold ${result.canOpenPairs ? "text-green-800" : "text-ink"}`}>
              {result.canOpenPairs ? t.pairsOk : fill(t.pairsShort, { n: pairsToOpen - result.pairs })}
            </p>
          </div>
        </section>
      )}

      {!picking && result && result.melds.length > 0 && (
        <section className="rounded-3xl bg-white p-4 ring-1 ring-black/5" aria-labelledby="best-h">
          <h3 id="best-h" className="mb-2 font-extrabold">{t.best}</h3>
          <ul className="space-y-2">
            {result.melds.map((m, i) => (
              <li key={i} className="flex flex-wrap items-center gap-1">
                <span className="mr-1 w-10 text-xs font-bold text-muted">{m.kind === "run" ? t.run : t.set}</span>
                {m.tiles.map((x, j) => (
                  <TileChip key={j} small color={x.color} number={x.number} joker={x.joker} label={`${t.colors[x.color]} ${x.number}${x.joker ? " ★" : ""}`} />
                ))}
                <span className="ml-auto text-sm font-bold tabular-nums">{m.points}</span>
              </li>
            ))}
          </ul>
          {(result.unused.length > 0 || result.unusedJokers > 0) && (
            <div className="mt-3 flex flex-wrap items-center gap-1 border-t border-black/5 pt-3">
              <span className="mr-1 text-xs font-bold text-muted">{t.notUsed}</span>
              {result.unused.map((x, j) => (
                <TileChip key={j} small color={x.color} number={x.number} label={`${t.colors[x.color]} ${x.number}`} />
              ))}
              {Array.from({ length: result.unusedJokers }, (_, j) => (
                <span key={`j${j}`} className="inline-flex h-10 w-8 items-center justify-center rounded-lg bg-[#fdf8ec] font-extrabold text-purple ring-1 ring-black/15">★</span>
              ))}
            </div>
          )}
        </section>
      )}

      {!picking && (
        <section className="rounded-3xl bg-white p-4 ring-1 ring-black/5" aria-labelledby="hand-h">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h3 id="hand-h" className="font-extrabold">{fill(t.yourTiles, { n: total })}</h3>
            <div className="flex gap-2">
              <button type="button" className="min-h-10 rounded-xl px-3 text-sm font-semibold ring-1 ring-black/10" onClick={clearHand}>
                {t.clear}
              </button>
              <button
                type="button"
                className="min-h-10 rounded-xl px-3 text-sm font-semibold ring-1 ring-black/10"
                onClick={() => {
                  clearHand();
                  setIndicator(null);
                  setNoOkey(false);
                  setPicking(true);
                }}
              >
                {t.newRound}
              </button>
            </div>
          </div>
          {total === 0 ? (
            <p className="text-sm text-muted">{t.empty}</p>
          ) : (
            <div className="flex flex-wrap gap-1">
              {sorted.map(({ x, i }) => (
                <TileChip key={i} color={x.color} number={x.number} onClick={() => removeAt(i)} label={`${t.colors[x.color]} ${x.number} – ${t.remove}`} />
              ))}
              {okey &&
                Array.from({ length: fakes }, (_, j) => (
                  <button key={`f${j}`} type="button" onClick={() => setFakes(fakes - 1)} aria-label={`${t.fake} (${okeyName}) – ${t.remove}`} className={`relative ${okeyBtn} ${TILE_TEXT[okey.color]}`}>
                    {okey.number}
                    <span className="absolute bottom-0.5 text-[9px] text-purple">✦</span>
                  </button>
                ))}
              {Array.from({ length: jokers }, (_, j) => (
                <button key={`j${j}`} type="button" onClick={() => setJokers(jokers - 1)} aria-label={`${t.okey} – ${t.remove}`} className={okeyBtn}>
                  ★
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      <section className={`space-y-2 rounded-3xl bg-white p-3 ring-1 ${picking ? "ring-2 ring-purple" : "ring-black/5"}`}>
        {COLORS.map((c) => (
          <div key={c} role="group" aria-label={t.colors[c]} className="grid gap-1" style={{ gridTemplateColumns: "repeat(13, minmax(0, 1fr))" }}>
            {Array.from({ length: 13 }, (_, i) => i + 1).map((n) => {
              const tile = { color: c, number: n };
              const isOkey = !picking && same(okey, tile);
              const cnt = isOkey ? jokers : (counts.get(`${c}-${n}`) ?? 0);
              const disabled = !picking && (full || (isOkey ? jokers >= 2 : cnt >= maxOf(tile)));
              return (
                <button
                  key={n}
                  type="button"
                  disabled={disabled}
                  onClick={() => tapGrid(tile)}
                  aria-label={isOkey ? `${t.colors[c]} ${n} (${t.okey})` : `${t.colors[c]} ${n}`}
                  className={`relative min-h-11 rounded-md bg-[#fdf8ec] text-sm font-extrabold ring-1 disabled:opacity-35 ${isOkey ? "ring-2 ring-purple" : "ring-black/15"} ${TILE_TEXT[c]}`}
                >
                  {n}
                  {isOkey && <span className="absolute bottom-0 left-0 right-0 text-[9px] leading-none text-purple">★</span>}
                  {cnt > 0 && <span className="absolute -right-1 -top-1 rounded-full bg-navy px-1 text-[10px] text-white">{cnt}</span>}
                </button>
              );
            })}
          </div>
        ))}
        {!picking && (
          <div className="flex items-center gap-3 pt-1">
            {okey ? (
              <button type="button" disabled={full || fakes >= 2} onClick={() => setFakes(fakes + 1)} className="min-h-12 shrink-0 rounded-xl bg-purple px-4 font-bold text-white disabled:opacity-40">
                ✦ {t.fake}
              </button>
            ) : (
              <button type="button" disabled={full || jokers >= 2} onClick={() => setJokers(jokers + 1)} className="min-h-12 shrink-0 rounded-xl bg-purple px-4 font-bold text-white disabled:opacity-40">
                ★ {t.okey}
              </button>
            )}
            <p className="text-xs text-muted">{okey ? fill(t.fakeHint, { tile: okeyName }) : t.okeyHint}</p>
          </div>
        )}
      </section>
      <p className="text-xs text-muted">{t.fair}</p>
    </div>
  );
}
