"use client";

import { useEffect, useMemo, useState } from "react";
import { analyzeHand, COLORS, type Tile, type TileColor } from "@/server/game-engine/tiles";
import type { Dictionary } from "@/i18n/dictionaries";

type T = Dictionary["calc"];
const STORE = "oqtime_calc_hand_v1";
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

export function Calculator({ t, openingMinimum = 101, pairsToOpen = 5 }: { t: T; openingMinimum?: number; pairsToOpen?: number }) {
  const [tiles, setTiles] = useState<Tile[]>([]);
  const [jokers, setJokers] = useState(0);

  // Hand onthouden op dit toestel (niet op de server).
  useEffect(() => {
    try {
      const raw = JSON.parse(localStorage.getItem(STORE) ?? "null");
      if (raw && Array.isArray(raw.tiles)) {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- eenmalig laden uit localStorage
        setTiles(raw.tiles);
        setJokers(Number(raw.jokers) || 0);
      }
    } catch {}
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(STORE, JSON.stringify({ tiles, jokers }));
    } catch {}
  }, [tiles, jokers]);

  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const x of tiles) m.set(keyOf(x), (m.get(keyOf(x)) ?? 0) + 1);
    return m;
  }, [tiles]);
  const full = tiles.length + jokers >= 22;

  // Bij elke wijziging opnieuw rekenen (gaat in milliseconden).
  const result = useMemo(() => {
    try {
      return analyzeHand(tiles, jokers, { openingMinimum, pairsToOpen });
    } catch {
      return null;
    }
  }, [tiles, jokers, openingMinimum, pairsToOpen]);

  const add = (tile: Tile) => {
    if (full || (counts.get(keyOf(tile)) ?? 0) >= 2) return;
    setTiles([...tiles, tile]);
  };
  const removeAt = (i: number) => setTiles(tiles.filter((_, j) => j !== i));
  const sorted = tiles.map((x, i) => ({ x, i })).sort((a, b) => COLORS.indexOf(a.x.color) - COLORS.indexOf(b.x.color) || a.x.number - b.x.number);
  const pct = result ? Math.min(100, Math.round((result.points / Math.max(1, openingMinimum)) * 100)) : 0;

  return (
    <div className="space-y-4">
      <p className="text-muted">{t.lead}</p>

      {result && (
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

      {result && result.melds.length > 0 && (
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

      <section className="rounded-3xl bg-white p-4 ring-1 ring-black/5" aria-labelledby="hand-h">
        <div className="mb-2 flex items-center justify-between">
          <h3 id="hand-h" className="font-extrabold">{fill(t.yourTiles, { n: tiles.length + jokers })}</h3>
          <button type="button" className="min-h-10 rounded-xl px-3 text-sm font-semibold ring-1 ring-black/10" onClick={() => { setTiles([]); setJokers(0); }}>
            {t.clear}
          </button>
        </div>
        {tiles.length + jokers === 0 ? (
          <p className="text-sm text-muted">{t.empty}</p>
        ) : (
          <div className="flex flex-wrap gap-1">
            {sorted.map(({ x, i }) => (
              <TileChip key={i} color={x.color} number={x.number} onClick={() => removeAt(i)} label={`${t.colors[x.color]} ${x.number} – ${t.remove}`} />
            ))}
            {Array.from({ length: jokers }, (_, j) => (
              <button key={`j${j}`} type="button" onClick={() => setJokers(jokers - 1)} aria-label={`${t.okey} – ${t.remove}`} className="inline-flex h-12 w-10 items-center justify-center rounded-lg bg-[#fdf8ec] text-xl font-extrabold text-purple shadow-sm ring-1 ring-black/15">
                ★
              </button>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-2 rounded-3xl bg-white p-3 ring-1 ring-black/5">
        {COLORS.map((c) => (
          <div key={c} role="group" aria-label={t.colors[c]} className="grid grid-cols-13 gap-1" style={{ gridTemplateColumns: "repeat(13, minmax(0, 1fr))" }}>
            {Array.from({ length: 13 }, (_, i) => i + 1).map((n) => {
              const cnt = counts.get(`${c}-${n}`) ?? 0;
              return (
                <button
                  key={n}
                  type="button"
                  disabled={full || cnt >= 2}
                  onClick={() => add({ color: c, number: n })}
                  aria-label={`${t.colors[c]} ${n}`}
                  className={`relative min-h-11 rounded-md bg-[#fdf8ec] text-sm font-extrabold ring-1 ring-black/15 disabled:opacity-35 ${TILE_TEXT[c]}`}
                >
                  {n}
                  {cnt > 0 && <span className="absolute -right-1 -top-1 rounded-full bg-navy px-1 text-[10px] text-white">{cnt}</span>}
                </button>
              );
            })}
          </div>
        ))}
        <div className="flex items-center gap-3 pt-1">
          <button type="button" disabled={full || jokers >= 2} onClick={() => setJokers(jokers + 1)} className="min-h-12 rounded-xl bg-purple px-4 font-bold text-white disabled:opacity-40">
            ★ {t.okey}
          </button>
          <p className="text-xs text-muted">{t.okeyHint}</p>
        </div>
      </section>
      <p className="text-xs text-muted">{t.fair}</p>
    </div>
  );
}
