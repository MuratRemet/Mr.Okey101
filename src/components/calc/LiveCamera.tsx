"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { analyzeHand, COLORS, type HandAnalysis, type Tile, type TileColor } from "@/server/game-engine/tiles";
import { recognizeLearned, type Example, type LearnedTile } from "@/lib/vision-local";
import type { Dictionary } from "@/i18n/dictionaries";
import type { ScannedTile } from "./CameraScan";
import { shareForLearning, type SharedTile } from "./share";

type T = Dictionary["calc"];
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ""));
const HEX: Record<TileColor, string> = { red: "#d62828", yellow: "#f08c00", blue: "#0f8b8d", black: "#12153d" };
const LIVE_SIZE = 1100; // kleinere rekenmaat dan bij een foto: sneller, nog steeds goed leesbaar

// ── Stenen volgen over meerdere beelden (een steen moet een paar keer hetzelfde gezien worden) ──

interface Track {
  cx: number;
  cy: number;
  size: number;
  votes: Map<string, number>;
  seen: number;
  lastFrame: number;
  box: [number, number, number, number];
}
const keyOf = (t: LearnedTile) => ("fake" in t ? "fake" : `${t.color}-${t.number}`);
const STABLE_HITS = 3;
const FORGET_AFTER = 4;

function updateTracks(tracks: Track[], found: LearnedTile[], frame: number, scale: number): Track[] {
  const used = new Set<Track>();
  for (const f of found) {
    const [x0, y0, x1, y1] = f.box.map((v) => v * scale) as [number, number, number, number];
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, size = Math.max(x1 - x0, y1 - y0);
    let best: Track | null = null, bd = Infinity;
    for (const t of tracks) {
      if (used.has(t)) continue;
      const d = Math.hypot(t.cx - cx, t.cy - cy);
      if (d < Math.max(t.size, size) * 0.8 && d < bd) { bd = d; best = t; }
    }
    const k = keyOf(f);
    if (best) {
      best.cx = best.cx * 0.5 + cx * 0.5;
      best.cy = best.cy * 0.5 + cy * 0.5;
      best.size = size;
      best.box = [x0, y0, x1, y1];
      best.votes.set(k, (best.votes.get(k) ?? 0) + 1);
      best.seen++;
      best.lastFrame = frame;
      used.add(best);
    } else {
      const t: Track = { cx, cy, size, votes: new Map([[k, 1]]), seen: 1, lastFrame: frame, box: [x0, y0, x1, y1] };
      tracks.push(t);
      used.add(t);
    }
  }
  return tracks.filter((t) => frame - t.lastFrame <= FORGET_AFTER);
}

function verdict(t: Track): { key: string; sure: boolean } {
  const [key, n] = [...t.votes.entries()].sort((a, b) => b[1] - a[1])[0];
  return { key, sure: t.seen >= STABLE_HITS && n / t.seen >= 0.5 };
}

// ── Van herkende stenen naar de rekenhulp-hand (okey = joker, sahte okey = de okey-steen) ──

function toHand(keys: string[], okey: Tile | null) {
  const tiles: Tile[] = [];
  let jokers = 0;
  const count = new Map<string, number>();
  for (const k of keys) {
    if (k === "fake") {
      if (okey) tiles.push(okey);
      else jokers++;
      continue;
    }
    const [color, num] = k.split("-");
    const tile = { color: color as TileColor, number: Number(num) };
    if (okey && okey.color === tile.color && okey.number === tile.number) {
      jokers++;
      continue;
    }
    const c = count.get(k) ?? 0;
    if (c >= 2) continue; // elke steen bestaat maar twee keer
    count.set(k, c + 1);
    tiles.push(tile);
  }
  return { tiles: tiles.slice(0, 22), jokers: Math.min(jokers, 2) };
}

/** Welke ene extra steen levert de meeste punten op? (alle 52 mogelijkheden doorrekenen) */
function bestAdditions(tiles: Tile[], jokers: number, opts: { openingMinimum: number; pairsToOpen: number }, base: HandAnalysis) {
  if (tiles.length + jokers >= 22) return [];
  const out: { tile: Tile; points: number; gain: number }[] = [];
  for (const color of COLORS)
    for (let n = 1; n <= 13; n++) {
      if (tiles.filter((t) => t.color === color && t.number === n).length >= 2) continue;
      try {
        const a = analyzeHand([...tiles, { color, number: n }], jokers, opts);
        if (a.points > base.points) out.push({ tile: { color, number: n }, points: a.points, gain: a.points - base.points });
      } catch {}
    }
  return out.sort((a, b) => b.gain - a.gain).slice(0, 4);
}

function Chip({ color, number, joker, small }: { color: TileColor; number: number; joker?: boolean; small?: boolean }) {
  return (
    <span className={`inline-flex ${small ? "h-9 w-7 text-sm" : "h-11 w-9 text-lg"} flex-col items-center justify-center rounded-md bg-[#fdf8ec] font-extrabold ring-1 ring-black/15`} style={{ color: HEX[color] }}>
      <span className="leading-none">{number}</span>
      {joker && <span className="text-[9px] leading-none text-purple">★</span>}
    </span>
  );
}

export function LiveCamera({
  t,
  examples,
  canonical,
  okey,
  openingMinimum,
  pairsToOpen,
  onApply,
  onClose,
}: {
  t: T;
  examples: Example[];
  canonical: Example[];
  okey: Tile | null;
  openingMinimum: number;
  pairsToOpen: number;
  onApply: (tiles: ScannedTile[]) => void;
  onClose: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const tracksRef = useRef<Track[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);
  const [stable, setStable] = useState<string[]>([]);
  const [shared, setShared] = useState<"" | "busy" | "ok" | "fail">("");
  const pausedRef = useRef(false);
  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  // camera starten (achtercamera) en per beeld herkennen
  useEffect(() => {
    let stream: MediaStream | null = null;
    let stop = false;
    let frame = 0;
    const grab = document.createElement("canvas");
    const run = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
      } catch {
        setError(t.live.noCamera);
        return;
      }
      const v = video.current!;
      v.srcObject = stream;
      await v.play().catch(() => {});
      const loop = async () => {
        if (stop) return;
        if (!pausedRef.current && v.videoWidth) {
          const s = Math.min(1, LIVE_SIZE / Math.max(v.videoWidth, v.videoHeight));
          grab.width = Math.round(v.videoWidth * s);
          grab.height = Math.round(v.videoHeight * s);
          const ctx = grab.getContext("2d", { willReadFrequently: true })!;
          ctx.drawImage(v, 0, 0, grab.width, grab.height);
          const img = ctx.getImageData(0, 0, grab.width, grab.height);
          const found = recognizeLearned({ data: img.data, width: img.width, height: img.height }, examples, 60, LIVE_SIZE, canonical);
          frame++;
          // vakken terugrekenen naar videopixels
          tracksRef.current = updateTracks(tracksRef.current, found, frame, 1 / s);
          draw(v);
          const keys = tracksRef.current.map(verdict).filter((x) => x.sure).map((x) => x.key);
          setStable((prev) => (prev.join() === [...keys].sort().join() ? prev : [...keys].sort()));
        }
        setTimeout(loop, 120); // even ademhalen voor de telefoon
      };
      void loop();
    };
    const draw = (v: HTMLVideoElement) => {
      const c = overlay.current;
      if (!c) return;
      c.width = v.videoWidth;
      c.height = v.videoHeight;
      const ctx = c.getContext("2d")!;
      ctx.clearRect(0, 0, c.width, c.height);
      for (const tr of tracksRef.current) {
        const { key, sure } = verdict(tr);
        const [x0, y0, x1, y1] = tr.box;
        ctx.lineWidth = Math.max(3, tr.size * 0.06);
        ctx.strokeStyle = sure ? "#16a34a" : "rgba(255,255,255,0.7)";
        ctx.strokeRect(x0 - 6, y0 - 6, x1 - x0 + 12, y1 - y0 + 12);
        if (!sure) continue;
        // digitale steen boven het getal
        const w = tr.size * 1.1, h = tr.size * 0.9, bx = (x0 + x1) / 2 - w / 2, by = y0 - h - 14;
        ctx.fillStyle = "#fdf8ec";
        ctx.beginPath();
        ctx.roundRect(bx, by, w, h, h * 0.18);
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = "rgba(0,0,0,0.3)";
        ctx.stroke();
        ctx.font = `800 ${h * 0.62}px system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        if (key === "fake") {
          ctx.fillStyle = "#7c3aed";
          ctx.fillText("✦", bx + w / 2, by + h / 2);
        } else {
          const [color, num] = key.split("-");
          ctx.fillStyle = HEX[color as TileColor];
          ctx.fillText(num, bx + w / 2, by + h / 2);
        }
      }
    };
    void run();
    return () => {
      stop = true;
      stream?.getTracks().forEach((tr) => tr.stop());
    };
  }, [examples, canonical, t.live.noCamera]);

  /** Huidig (gepauzeerd) beeld + herkende stenen delen om te leren. */
  const share = async () => {
    const v = video.current;
    if (!v?.videoWidth) return;
    setShared("busy");
    const c = document.createElement("canvas");
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    const ctx = c.getContext("2d")!;
    ctx.drawImage(v, 0, 0);
    const img = ctx.getImageData(0, 0, c.width, c.height);
    const tiles: SharedTile[] = tracksRef.current.flatMap((tr): SharedTile[] => {
      const { key, sure } = verdict(tr);
      if (!sure) return [];
      if (key === "fake") return [{ box: tr.box, fake: true as const }];
      const [color, num] = key.split("-");
      return [{ box: tr.box, color: color as TileColor, number: Number(num) }];
    });
    const ok = await shareForLearning({ data: img.data, width: img.width, height: img.height }, tiles);
    setShared(ok ? "ok" : "fail");
  };

  const opts = useMemo(() => ({ openingMinimum, pairsToOpen }), [openingMinimum, pairsToOpen]);
  const hand = useMemo(() => toHand(stable, okey), [stable, okey]);
  const analysis = useMemo(() => {
    try {
      return analyzeHand(hand.tiles, hand.jokers, opts);
    } catch {
      return null;
    }
  }, [hand, opts]);
  const additions = useMemo(() => (analysis && !analysis.canOpen ? bestAdditions(hand.tiles, hand.jokers, opts, analysis) : []), [analysis, hand, opts]);
  const name = (c: TileColor, n: number) => `${t.colors[c]} ${n}`;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black" role="dialog" aria-modal="true" aria-label={t.live.title}>
      <div className="relative min-h-0 flex-1">
        <video ref={video} playsInline muted className="absolute inset-0 h-full w-full object-contain" />
        <canvas ref={overlay} className="pointer-events-none absolute inset-0 h-full w-full object-contain" />
        <div className="absolute left-0 right-0 top-0 flex items-center justify-between gap-2 bg-gradient-to-b from-black/70 to-transparent p-3 text-white">
          <span className="text-sm font-semibold">{fill(t.live.seen, { n: stable.length })}</span>
          <div className="flex gap-2">
            <button
              type="button"
              className="min-h-11 rounded-xl bg-white/20 px-3 font-bold"
              onClick={() => {
                setPaused(!paused);
                setShared("");
              }}
            >
              {paused ? `▶ ${t.live.resume}` : `⏸ ${t.live.pause}`}
            </button>
            <button type="button" className="min-h-11 rounded-xl bg-white/20 px-3 font-bold" onClick={onClose} aria-label={t.close}>✕</button>
          </div>
        </div>
        {paused && (
          <div className="absolute inset-x-3 bottom-3 rounded-2xl bg-white/95 p-3 text-sm">
            {shared === "ok" ? (
              <p className="font-semibold text-green-800">{t.live.shareThanks}</p>
            ) : (
              <>
                <p className="mb-2">{t.live.shareInfo}</p>
                <button type="button" disabled={shared === "busy"} className="min-h-11 rounded-xl bg-purple px-4 font-bold text-white disabled:opacity-60" onClick={() => void share()}>
                  📤 {shared === "busy" ? t.live.sharing : t.live.share}
                </button>
                {shared === "fail" && <span className="ml-2 text-red-700">{t.live.shareFailed}</span>}
              </>
            )}
          </div>
        )}
        {error && <p role="alert" className="absolute inset-x-4 top-20 rounded-2xl bg-red-50 p-4 font-semibold text-red-800">{error}</p>}
      </div>

      <section className="max-h-[48vh] overflow-y-auto rounded-t-3xl bg-white p-4" aria-live="polite">
        {!analysis || stable.length === 0 ? (
          <p className="text-sm text-muted">{t.live.aim}</p>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <p className={`text-2xl font-extrabold ${analysis.canOpen ? "text-green-700" : ""}`}>
                {analysis.points} <span className="text-base font-bold text-muted">/ {openingMinimum}</span>
              </p>
              <p className="text-sm font-semibold">{analysis.canOpen ? t.canOpen : fill(t.short, { n: openingMinimum - analysis.points })}</p>
              <p className="text-sm text-muted">
                {t.pairs}: {analysis.pairs}/{pairsToOpen} {analysis.canOpenPairs && "✓"}
              </p>
            </div>

            {analysis.melds.length > 0 && (
              <ol className="space-y-2">
                {analysis.melds.map((m, i) => (
                  <li key={i} className="flex flex-wrap items-center gap-1">
                    <span className="mr-1 text-xs font-bold text-muted">
                      {fill(t.live.step, { n: i + 1 })} · {m.kind === "run" ? t.run : t.set}
                    </span>
                    {m.tiles.map((x, j) => (
                      <Chip key={j} small color={x.color} number={x.number} joker={x.joker} />
                    ))}
                    <span className="ml-auto text-sm font-bold">+{m.points}</span>
                  </li>
                ))}
              </ol>
            )}
            {(analysis.unused.length > 0 || analysis.unusedJokers > 0) && (
              <div className="flex flex-wrap items-center gap-1 border-t border-black/5 pt-2">
                <span className="mr-1 text-xs font-bold text-muted">{t.notUsed}</span>
                {analysis.unused.map((x, j) => (
                  <Chip key={j} small color={x.color} number={x.number} />
                ))}
                {analysis.unusedJokers > 0 && <span className="text-sm font-bold text-purple">★×{analysis.unusedJokers}</span>}
              </div>
            )}
            {additions.length > 0 && (
              <div className="rounded-2xl bg-purple/10 p-3">
                <p className="mb-1 text-sm font-bold text-purple">{t.live.wanted}</p>
                <div className="flex flex-wrap gap-3">
                  {additions.map((a, i) => (
                    <span key={i} className="flex items-center gap-1 text-sm font-semibold" title={name(a.tile.color, a.tile.number)}>
                      <Chip small color={a.tile.color} number={a.tile.number} /> +{a.gain}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            disabled={stable.length === 0}
            className="min-h-12 flex-1 rounded-2xl bg-purple px-4 font-bold text-white disabled:opacity-50"
            onClick={() => {
              onApply(stable.map((k) => (k === "fake" ? { fake: true as const } : { color: k.split("-")[0] as TileColor, number: Number(k.split("-")[1]) })));
              onClose();
            }}
          >
            {t.live.apply}
          </button>
          <button type="button" className="min-h-12 rounded-2xl px-4 font-semibold ring-1 ring-black/10" onClick={onClose}>
            {t.close}
          </button>
        </div>
        <p className="mt-2 text-xs text-muted">{t.live.note}</p>
      </section>
    </div>
  );
}
