"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Dictionary } from "@/i18n/dictionaries";
import {
  canonicalize,
  classifyAll,
  classifyColor,
  featureOf,
  fromB64,
  groupForBox,
  inkColorOf,
  prepare,
  toB64,
  type Example,
  type Group,
  type Prepared,
} from "@/lib/vision-local";
import type { TileColor } from "@/server/game-engine/tiles";

type T = Dictionary["admin"]["vision"];
type Kind = "tile" | "fake" | "none";
interface Item {
  group: Group;
  kind: Kind | null; // null = nog niet aangegeven
  color: TileColor | null;
  number: number | null;
  guessColor: TileColor;
  guessNumber: number | null;
  rgb: [number, number, number];
}
interface SampleRow {
  id: string;
  createdAt: string;
  status: "approved" | "pending";
  source: string;
  tiles: number;
  fakes: number;
}

const COLORS: { c: TileColor; cls: string }[] = [
  { c: "red", cls: "bg-[#d62828] text-white" },
  { c: "yellow", cls: "bg-[#f08c00] text-white" },
  { c: "blue", cls: "bg-[#0f8b8d] text-white" },
  { c: "black", cls: "bg-[#12153d] text-white" },
];
const TEXT: Record<TileColor, string> = { red: "text-[#d62828]", yellow: "text-[#f08c00]", blue: "text-[#0f8b8d]", black: "text-[#12153d]" };
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ""));

async function loadPhoto(file: File): Promise<{ data: Uint8ClampedArray; width: number; height: number }> {
  const bmp = await createImageBitmap(file);
  const s = Math.min(1, 3000 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * s);
  c.height = Math.round(bmp.height * s);
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  const d = ctx.getImageData(0, 0, c.width, c.height);
  return { data: d.data, width: d.width, height: d.height };
}

export function VisionTrainer({ t }: { t: T }) {
  const [prep, setPrep] = useState<Prepared | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string>("");
  const [items, setItems] = useState<Item[]>([]);
  const [cur, setCur] = useState(0);
  const [busy, setBusy] = useState<"" | "load" | "save">("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [examples, setExamples] = useState<Example[]>([]);
  const [samples, setSamples] = useState<SampleRow[]>([]);
  const [reviewing, setReviewing] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const cropRef = useRef<HTMLCanvasElement>(null);

  const refresh = useCallback(async () => {
    const [m, l] = await Promise.all([
      fetch("/api/vision/model", { cache: "no-store" }).then((r) => r.json()).catch(() => ({ examples: [] })),
      fetch("/api/vision/samples", { cache: "no-store" }).then((r) => r.json()).catch(() => ({ samples: [] })),
    ]);
    setExamples((m.examples ?? []).map((e: { f: string; n: number; c: TileColor; rgb?: [number, number, number]; s?: number }) => ({ f: fromB64(e.f), n: e.n, c: e.c, rgb: e.rgb, src: String(e.s ?? "") })));
    setSamples(l.samples ?? []);
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- eenmalig laden van de leerdata
    void refresh();
  }, [refresh]);

  const canon = useMemo(() => canonicalize(examples), [examples]);
  const tileExamples = useMemo(() => examples.filter((e) => e.n > 0), [examples]);
  const makeItem = useCallback(
    (p: Prepared, g: Group, guess?: number | null): Item => {
      const { rgb, color } = inkColorOf(p, g);
      const guessNumber = guess !== undefined ? guess : examples.length >= 13 ? (classifyAll(p, [g], canon)[0]?.number ?? null) : null;
      return { group: g, kind: null, color: null, number: null, guessColor: g.comps.length ? classifyColor(rgb, tileExamples) : color, guessNumber: guessNumber || null, rgb };
    },
    [examples, canon, tileExamples],
  );

  /** Een gedeeld beeld van een speler openen: de herkende stenen staan al ingevuld als gok. */
  const review = async (id: string) => {
    setBusy("load");
    setMsg(null);
    try {
      const s = (await fetch(`/api/vision/samples?id=${encodeURIComponent(id)}`, { cache: "no-store" }).then((r) => r.json())) as {
        image: string;
        labels: { box: [number, number, number, number]; kind: string; color?: TileColor; number?: number }[];
      };
      const url = `data:image/jpeg;base64,${s.image}`;
      const imgEl = new Image();
      imgEl.src = url;
      await imgEl.decode();
      const c = document.createElement("canvas");
      c.width = imgEl.naturalWidth;
      c.height = imgEl.naturalHeight;
      const ctx = c.getContext("2d")!;
      ctx.drawImage(imgEl, 0, 0);
      const d = ctx.getImageData(0, 0, c.width, c.height);
      const p = prepare({ data: d.data, width: d.width, height: d.height });
      const fromLabels = s.labels.filter((l) => l.kind !== "none").map((l) => {
        const it = makeItem(p, groupForBox(p, l.box), l.kind === "tile" ? (l.number ?? null) : null);
        return l.kind === "tile" && l.color ? { ...it, guessColor: l.color } : it;
      });
      // getallen die de app vond maar die de speler-herkenning niet had
      const extra = p.groups.filter((g) => !fromLabels.some((i) => i.group === g)).map((g) => makeItem(p, g));
      setPhotoUrl(url);
      setPrep(p);
      setItems([...fromLabels, ...extra]);
      setCur(0);
      setReviewing(id);
    } catch {
      setMsg({ ok: false, text: t.loadFailed });
    } finally {
      setBusy("");
    }
  };

  const onFile = async (file: File) => {
    setReviewing(null);
    setBusy("load");
    setMsg(null);
    try {
      const photo = await loadPhoto(file);
      await new Promise((r) => setTimeout(r, 30)); // scherm eerst laten bijwerken
      const p = prepare(photo);
      const c = document.createElement("canvas");
      c.width = p.work.width;
      c.height = p.work.height;
      c.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(p.work.data), p.work.width, p.work.height), 0, 0);
      setPhotoUrl(c.toDataURL("image/jpeg", 0.88));
      // leesvolgorde: rij voor rij
      const rowH = Math.max(1, ...p.groups.map((g) => g.digit)) * 1.2;
      const gs = [...p.groups].sort((a, b) => Math.round(a.box[1] / rowH) - Math.round(b.box[1] / rowH) || a.box[0] - b.box[0]);
      setPrep(p);
      // alle getallen van de foto tegelijk raden (dan klopt de draairichting beter)
      const guesses = examples.length >= 13 ? classifyAll(p, gs, canon) : gs.map(() => null);
      setItems(gs.map((g, k) => makeItem(p, g, guesses[k]?.number ?? null)));
      setCur(0);
    } catch (e) {
      console.error(e);
      setMsg({ ok: false, text: t.loadFailed });
    } finally {
      setBusy("");
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  // uitvergrote uitsnede van de huidige steen
  useEffect(() => {
    const canvas = cropRef.current;
    const it = items[cur];
    if (!canvas || !prep || !it) return;
    const [x0, y0, x1, y1] = it.group.box;
    const pad = it.group.digit * 0.6;
    const sx = Math.max(0, x0 - pad), sy = Math.max(0, y0 - pad);
    const sw = Math.min(prep.w, x1 + pad) - sx, sh = Math.min(prep.h, y1 + pad) - sy;
    const scale = Math.min(220 / sw, 160 / sh);
    canvas.width = Math.round(sw * scale);
    canvas.height = Math.round(sh * scale);
    const tmp = document.createElement("canvas");
    tmp.width = prep.w;
    tmp.height = prep.h;
    tmp.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(prep.work.data), prep.w, prep.h), 0, 0);
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(tmp, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = "#7c3aed";
    ctx.lineWidth = 3;
    ctx.strokeRect((x0 - sx) * scale, (y0 - sy) * scale, (x1 - x0) * scale, (y1 - y0) * scale);
  }, [cur, items, prep]);

  const set = (patch: Partial<Item>, advance = false) => {
    setItems((list) => list.map((it, i) => (i === cur ? { ...it, ...patch } : it)));
    if (advance) setCur((c) => Math.min(c + 1, items.length));
  };

  const it = items[cur];
  const done = items.filter((i) => i.kind !== null).length;
  const medianDigit = useMemo(() => {
    const d = items.map((i) => i.group.digit).sort((a, b) => a - b);
    return d.length ? d[Math.floor(d.length / 2)] : 40;
  }, [items]);

  const addAt = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!prep) return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * prep.w;
    const y = ((e.clientY - r.top) / r.height) * prep.h;
    // tik op een bestaand vak = dat vak kiezen
    const hit = items.findIndex((i) => x >= i.group.box[0] - 4 && x <= i.group.box[2] + 4 && y >= i.group.box[1] - 4 && y <= i.group.box[3] + 4);
    if (hit >= 0) {
      setCur(hit);
      return;
    }
    const half = medianDigit * 0.75;
    const g = groupForBox(prep, [x - half, y - half * 0.85, x + half, y + half * 0.85].map(Math.round) as [number, number, number, number]);
    setItems((list) => [...list, makeItem(prep, g)]);
    setCur(items.length);
  };

  const save = async () => {
    if (!prep) return;
    const labels = items
      .filter((i) => i.kind !== null)
      .map((i) => {
        const feat = i.kind !== "none" ? featureOf(prep, i.group, 0) : null;
        return {
          box: i.group.box,
          kind: i.kind,
          color: i.kind === "tile" ? i.color : undefined,
          number: i.kind === "tile" ? i.number : undefined,
          feat: feat ? toB64(feat) : undefined,
          rgb: i.kind === "tile" && i.group.comps.length ? i.rgb : undefined,
        };
      });
    if (!labels.length) return;
    setBusy("save");
    try {
      const res = await fetch("/api/vision/samples", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ image: photoUrl, width: prep.w, height: prep.h, labels, replaces: reviewing }),
      });
      if (!res.ok) throw new Error(String(res.status));
      setMsg({ ok: true, text: fill(t.saved, { n: labels.length }) });
      setPrep(null);
      setItems([]);
      setPhotoUrl("");
      setReviewing(null);
      await refresh();
    } catch {
      setMsg({ ok: false, text: t.saveFailed });
    } finally {
      setBusy("");
    }
  };

  const remove = async (id: string) => {
    if (!window.confirm(t.deleteConfirm)) return;
    await fetch(`/api/vision/samples?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    await refresh();
  };

  // voortgang per getal
  const perNumber = useMemo(() => {
    const m = new Map<number, number>();
    for (const e of examples) m.set(e.n, (m.get(e.n) ?? 0) + 1);
    return m;
  }, [examples]);

  const btn = "min-h-12 rounded-2xl px-4 font-bold";
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">{t.lead}</p>
      <div className="flex flex-wrap gap-1 text-xs" aria-label={t.progress}>
        {Array.from({ length: 13 }, (_, i) => i + 1).map((n) => (
          <span key={n} className={`rounded-full px-2 py-1 font-bold ${(perNumber.get(n) ?? 0) >= 10 ? "bg-green-100 text-green-900" : "bg-black/5"}`}>
            {n}: {perNumber.get(n) ?? 0}
          </span>
        ))}
      </div>
      <p className="text-xs text-muted">{fill(t.stats, { photos: samples.filter((s) => s.status === "approved").length, tiles: examples.length })}</p>

      <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && void onFile(e.target.files[0])} />
      {!prep && (
        <button type="button" disabled={!!busy} onClick={() => fileRef.current?.click()} className={`${btn} w-full bg-purple text-white disabled:opacity-60`}>
          {busy === "load" ? t.loading : `📷 ${t.choose}`}
        </button>
      )}
      {msg && <p role={msg.ok ? "status" : "alert"} className={`rounded-2xl px-4 py-3 text-sm font-semibold ${msg.ok ? "bg-green-50 text-green-900" : "bg-red-50 text-red-800"}`}>{msg.text}</p>}

      {prep && (
        <>
          <div className="relative cursor-crosshair overflow-hidden rounded-2xl ring-1 ring-black/10" onClick={addAt}>
            {/* eslint-disable-next-line @next/next/no-img-element -- lokale foto, geen optimalisatie nodig */}
            <img src={photoUrl} alt="" className="block w-full select-none" draggable={false} />
            <svg viewBox={`0 0 ${prep.w} ${prep.h}`} className="pointer-events-none absolute inset-0 h-full w-full">
              {items.map((i, k) => (
                <g key={k}>
                  <rect
                    x={i.group.box[0] - 3}
                    y={i.group.box[1] - 3}
                    width={i.group.box[2] - i.group.box[0] + 6}
                    height={i.group.box[3] - i.group.box[1] + 6}
                    fill="none"
                    stroke={k === cur ? "#7c3aed" : i.kind === null ? "#f59e0b" : i.kind === "none" ? "#9ca3af" : "#16a34a"}
                    strokeWidth={k === cur ? 6 : 3}
                  />
                  {i.kind === "tile" && (
                    <text x={i.group.box[0]} y={i.group.box[1] - 8} fontSize={medianDigit * 0.55} fontWeight="bold" fill="#fff" stroke="#000" strokeWidth={1}>
                      {i.number}
                    </text>
                  )}
                </g>
              ))}
            </svg>
          </div>
          <p className="text-xs text-muted">{t.tapHint}</p>

          {it ? (
            <section className="space-y-3 rounded-3xl bg-white p-4 ring-1 ring-black/5" aria-label={t.current}>
              <div className="flex items-center justify-between">
                <p className="font-extrabold">{fill(t.tileOf, { n: cur + 1, total: items.length })}</p>
                <div className="flex gap-2">
                  <button type="button" className="min-h-10 rounded-xl px-3 ring-1 ring-black/10" disabled={cur === 0} onClick={() => setCur(cur - 1)} aria-label={t.prev}>←</button>
                  <button type="button" className="min-h-10 rounded-xl px-3 ring-1 ring-black/10" disabled={cur >= items.length - 1} onClick={() => setCur(cur + 1)} aria-label={t.next}>→</button>
                </div>
              </div>
              <canvas ref={cropRef} className="mx-auto block rounded-xl bg-black/5" />
              {(it.guessNumber || it.kind === null) && (
                <p className="text-center text-sm">
                  {t.guess}: <span className={`font-extrabold ${TEXT[it.color ?? it.guessColor]}`}>{t.colors[it.color ?? it.guessColor]} {it.number ?? it.guessNumber ?? "?"}</span>
                </p>
              )}
              <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label={t.color}>
                {COLORS.map(({ c, cls }) => (
                  <button key={c} type="button" role="radio" aria-checked={(it.color ?? it.guessColor) === c} onClick={() => set({ color: c })} className={`${btn} ${cls} ${(it.color ?? it.guessColor) === c ? "ring-4 ring-purple ring-offset-2" : "opacity-70"}`}>
                    {t.colors[c]}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1.5" role="group" aria-label={t.number}>
                {Array.from({ length: 13 }, (_, i) => i + 1).map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => set({ kind: "tile", number: n, color: it.color ?? it.guessColor }, true)}
                    className={`min-h-12 rounded-xl bg-[#fdf8ec] text-lg font-extrabold ring-1 ${it.kind === "tile" && it.number === n ? "ring-4 ring-purple" : it.guessNumber === n ? "ring-2 ring-orange" : "ring-black/15"} ${TEXT[it.color ?? it.guessColor]}`}
                  >
                    {n}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-2">
                {it.guessNumber && it.kind === null && (
                  <button type="button" className={`${btn} bg-green-600 text-white`} onClick={() => set({ kind: "tile", number: it.guessNumber, color: it.color ?? it.guessColor }, true)}>
                    ✓ {t.correct}
                  </button>
                )}
                <button type="button" className={`${btn} ring-1 ring-black/10`} onClick={() => set({ kind: "fake", number: null }, true)}>✦ {t.fake}</button>
                <button type="button" className={`${btn} ring-1 ring-black/10`} onClick={() => set({ kind: "none", number: null }, true)}>✕ {t.none}</button>
              </div>
            </section>
          ) : (
            <p className="rounded-2xl bg-green-50 px-4 py-3 text-sm font-semibold text-green-900">{t.allDone}</p>
          )}

          <div className="sticky bottom-[calc(3.5rem+env(safe-area-inset-bottom))] -mx-4 flex gap-2 border-t border-black/5 bg-surface/95 px-4 py-3 backdrop-blur">
            <button type="button" disabled={!!busy || done === 0} onClick={() => void save()} className={`${btn} flex-1 bg-purple text-white disabled:opacity-50`}>
              {busy === "save" ? t.saving : fill(t.save, { n: done, total: items.length })}
            </button>
            <button
              type="button"
              className={`${btn} ring-1 ring-black/10`}
              onClick={() => {
                setPrep(null);
                setItems([]);
              }}
            >
              {t.cancel}
            </button>
          </div>
        </>
      )}

      {!prep && samples.some((s) => s.status === "pending") && (
        <section className="rounded-3xl bg-orange/10 p-4 ring-1 ring-orange/30">
          <h3 className="mb-1 font-extrabold">{fill(t.queue, { n: samples.filter((s) => s.status === "pending").length })}</h3>
          <p className="mb-2 text-sm text-muted">{t.queueInfo}</p>
          <ul className="divide-y divide-black/5 text-sm">
            {samples
              .filter((s) => s.status === "pending")
              .map((s) => (
                <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span>
                    {new Date(s.createdAt).toLocaleString("nl", { dateStyle: "short", timeStyle: "short" })} · {fill(t.tilesN, { n: s.tiles })}
                  </span>
                  <span className="flex gap-2">
                    <button type="button" disabled={!!busy} className="min-h-10 rounded-xl bg-purple px-3 font-bold text-white" onClick={() => void review(s.id)}>{t.review}</button>
                    <button type="button" className="min-h-10 rounded-xl px-3 text-red-700 ring-1 ring-red-200" onClick={() => void remove(s.id)}>{t.discard}</button>
                  </span>
                </li>
              ))}
          </ul>
        </section>
      )}

      {samples.length > 0 && !prep && (
        <section className="rounded-3xl bg-white p-4 ring-1 ring-black/5">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="font-extrabold">{t.photos}</h3>
            <a href="/api/vision/samples/export" download className="text-sm font-bold text-purple underline">{t.export}</a>
          </div>
          <ul className="divide-y divide-black/5 text-sm">
            {samples.filter((s) => s.status === "approved").map((s) => (
              <li key={s.id} className="flex items-center justify-between py-2">
                <span>
                  {new Date(s.createdAt).toLocaleString("nl", { dateStyle: "short", timeStyle: "short" })} · {fill(t.tilesN, { n: s.tiles })}
                  {s.fakes ? ` · ${s.fakes} sahte` : ""}
                </span>
                <button type="button" className="min-h-10 rounded-xl px-3 text-red-700 ring-1 ring-red-200" onClick={() => void remove(s.id)}>{t.delete}</button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
