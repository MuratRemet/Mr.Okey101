"use client";

import { useEffect, useRef, useState } from "react";
import type { TileColor } from "@/server/game-engine/tiles";
import type { Dictionary } from "@/i18n/dictionaries";
import { fromB64, modelReady, recognizeLearned, type Example } from "@/lib/vision-local";

type T = Dictionary["calc"];
export type ScannedTile = { color: TileColor; number: number } | { fake: true };

const CONSENT = "oqtime_camera_consent_v1";
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ""));

/** Maakt de foto kleiner (max 1600 px, JPEG) zodat hij snel verstuurd is. */
async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("blob"))), "image/jpeg", 0.85));
}

/** Foto inlezen als pixels (max 3000 px) voor de herkenning op het toestel. */
async function pixels(file: File) {
  const bmp = await createImageBitmap(file);
  const s = Math.min(1, 3000 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * s);
  c.height = Math.round(bmp.height * s);
  const ctx = c.getContext("2d")!;
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  const d = ctx.getImageData(0, 0, c.width, c.height);
  return { data: d.data, width: d.width, height: d.height };
}

type Mode = "off" | "local" | "ai";

/**
 * Knop "Foto van mijn stenen".
 * - "local": gratis herkenning op het toestel met wat Murat de app heeft geleerd (foto verlaat de telefoon niet);
 * - "ai": herkenning via de AI-dienst (alleen als daar een sleutel voor is ingesteld);
 * - verborgen als geen van beide kan, of als de zaak de camera heeft uitgezet (enabled = false).
 */
export function CameraScan({ t, enabled, onTiles }: { t: T; enabled?: boolean; onTiles: (tiles: ScannedTile[]) => void }) {
  const [mode, setMode] = useState<Mode>("off");
  const [examples, setExamples] = useState<Example[]>([]);
  const available = mode !== "off";
  const [consent, setConsent] = useState(false);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- toestemming eenmalig uit localStorage lezen
      setConsent(localStorage.getItem(CONSENT) === "1");
    } catch {}
    if (enabled === false) {
      setMode("off");
      return;
    }
    let alive = true;
    (async () => {
      const [ai, model] = await Promise.all([
        fetch("/api/vision/tiles", { cache: "no-store" }).then((r) => r.json()).catch(() => ({})),
        fetch("/api/vision/model").then((r) => r.json()).catch(() => ({ examples: [] })),
      ]);
      if (!alive) return;
      const ex: Example[] = (model.examples ?? []).map((e: { f: string; n: number; c: TileColor; rgb?: [number, number, number]; s?: number }) => ({ f: fromB64(e.f), n: e.n, c: e.c, rgb: e.rgb, src: String(e.s ?? "") }));
      setExamples(ex);
      // gratis eerst; de AI alleen als er nog niet genoeg geleerd is
      setMode(modelReady(ex) ? "local" : ai.enabled ? "ai" : "off");
    })();
    return () => {
      alive = false;
    };
  }, [enabled]);

  if (!available) return null;

  const start = () => {
    setMsg(null);
    if (!consent && mode === "ai") setAsking(true);
    else input.current?.click();
  };

  const send = async (file: File) => {
    setBusy(true);
    setMsg(null);
    if (mode === "local") {
      try {
        await new Promise((r) => setTimeout(r, 30)); // scherm eerst bijwerken ("Stenen herkennen…")
        const found = recognizeLearned(await pixels(file), examples);
        if (!found.length) setMsg({ ok: false, text: t.camera.nothing });
        else {
          onTiles(found.map((f) => ("fake" in f ? { fake: true as const } : { color: f.color, number: f.number })));
          setMsg({ ok: true, text: fill(t.camera.found, { n: found.length }) });
        }
      } catch {
        setMsg({ ok: false, text: t.camera.errors.failed });
      } finally {
        setBusy(false);
        if (input.current) input.current.value = "";
      }
      return;
    }
    try {
      const body = new FormData();
      body.append("photo", await shrink(file), "rack.jpg");
      const res = await fetch("/api/vision/tiles", { method: "POST", body });
      const data = (await res.json().catch(() => ({}))) as { tiles?: ScannedTile[]; uncertain?: number; error?: string };
      if (!res.ok || !data.tiles) {
        setMsg({ ok: false, text: t.camera.errors[(data.error as keyof T["camera"]["errors"]) ?? "failed"] ?? t.camera.errors.failed });
        return;
      }
      if (data.tiles.length === 0) {
        setMsg({ ok: false, text: t.camera.nothing });
        return;
      }
      onTiles(data.tiles);
      setMsg({ ok: true, text: `${fill(t.camera.found, { n: data.tiles.length })} ${data.uncertain ? fill(t.camera.uncertain, { n: data.uncertain }) : ""}` });
    } catch {
      setMsg({ ok: false, text: t.camera.errors.failed });
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };

  return (
    <section className="rounded-3xl bg-white p-4 ring-1 ring-black/5" aria-label={t.camera.button}>
      <input
        ref={input}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void send(f);
        }}
      />
      {asking ? (
        <div className="space-y-3">
          <p className="text-sm">{t.camera.consent}</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="min-h-12 rounded-2xl bg-purple px-5 font-bold text-white"
              onClick={() => {
                try {
                  localStorage.setItem(CONSENT, "1");
                } catch {}
                setConsent(true);
                setAsking(false);
                input.current?.click();
              }}
            >
              {t.camera.agree}
            </button>
            <button type="button" className="min-h-12 rounded-2xl px-5 font-semibold ring-1 ring-black/10" onClick={() => setAsking(false)}>
              {t.close}
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" disabled={busy} onClick={start} className="min-h-12 rounded-2xl bg-navy px-5 font-bold text-white disabled:opacity-60">
            {busy ? t.camera.busy : `📷 ${t.camera.button}`}
          </button>
          <p className="w-full text-xs text-muted sm:w-auto sm:flex-1">
            {t.camera.hint} {mode === "local" && t.camera.localNote}
          </p>
        </div>
      )}
      {msg && (
        <p role={msg.ok ? "status" : "alert"} className={`mt-3 rounded-2xl px-4 py-3 text-sm font-semibold ${msg.ok ? "bg-green-50 text-green-900" : "bg-red-50 text-red-800"}`}>
          {msg.text}
        </p>
      )}
    </section>
  );
}
