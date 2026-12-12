"use client";

import { useEffect, useRef, useState } from "react";
import type { TileColor } from "@/server/game-engine/tiles";
import type { Dictionary } from "@/i18n/dictionaries";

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

/**
 * Knop "Foto van mijn stenen". Alleen zichtbaar als de herkenning op de server aan staat.
 * enabled: true/false vanuit de tafel (instelling van de zaak); undefined = zelf navragen bij de server.
 */
export function CameraScan({ t, enabled, onTiles }: { t: T; enabled?: boolean; onTiles: (tiles: ScannedTile[]) => void }) {
  const [available, setAvailable] = useState<boolean>(enabled ?? false);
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
    if (enabled !== undefined) {
      setAvailable(enabled);
      return;
    }
    let alive = true;
    fetch("/api/vision/tiles", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { enabled?: boolean }) => alive && setAvailable(!!d.enabled))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [enabled]);

  if (!available) return null;

  const start = () => {
    setMsg(null);
    if (!consent) setAsking(true);
    else input.current?.click();
  };

  const send = async (file: File) => {
    setBusy(true);
    setMsg(null);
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
          <p className="w-full text-xs text-muted sm:w-auto sm:flex-1">{t.camera.hint}</p>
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
