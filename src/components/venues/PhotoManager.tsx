"use client";

import { useRef, useState } from "react";
import type { PhotoMeta } from "@/server/venues/photos";

type T = { logo: string; photos: string; addLogo: string; addPhotos: string; uploading: string; remove: string; removeConfirm: string; left: string; right: string; hint: string; errors: Record<string, string> };

/** Foto verkleinen in de browser (scheelt data en opslag) en als JPEG of PNG teruggeven als data-URL. */
async function shrink(file: File, max: number, png: boolean): Promise<string> {
  const bmp = await createImageBitmap(file);
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * s);
  c.height = Math.round(bmp.height * s);
  const g = c.getContext("2d")!;
  if (!png) {
    g.fillStyle = "#fff";
    g.fillRect(0, 0, c.width, c.height);
  }
  g.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  let q = 0.85;
  let url = png ? c.toDataURL("image/png") : c.toDataURL("image/jpeg", q);
  while (!png && url.length > 1_100_000 && q > 0.4) url = c.toDataURL("image/jpeg", (q -= 0.1));
  return url;
}

export function PhotoManager({ businessId, initial, t }: { businessId: string; initial: PhotoMeta[]; t: T }) {
  const [photos, setPhotos] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const logoInput = useRef<HTMLInputElement>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const call = async (body: object) => {
    const r = await fetch(`/api/business/${businessId}/photos`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const j = (await r.json().catch(() => ({}))) as { photos?: PhotoMeta[]; error?: string };
    if (j.photos) setPhotos(j.photos);
    if (!r.ok) setErr(t.errors[j.error ?? "unknown"] ?? t.errors.unknown);
    return r.ok;
  };
  const upload = async (files: FileList | null, kind: "logo" | "photo") => {
    if (!files?.length) return;
    setBusy(true);
    setErr("");
    try {
      for (const f of [...files].slice(0, kind === "logo" ? 1 : 8)) {
        const data = await shrink(f, kind === "logo" ? 512 : 1600, kind === "logo" && f.type === "image/png");
        if (!(await call({ op: "add", kind, data }))) break;
      }
    } catch {
      setErr(t.errors.badImage);
    } finally {
      setBusy(false);
      if (logoInput.current) logoInput.current.value = "";
      if (photoInput.current) photoInput.current.value = "";
    }
  };
  const logo = photos.find((p) => p.kind === "logo");
  const list = photos.filter((p) => p.kind === "photo");
  const btn = "min-h-11 rounded-xl px-4 font-bold ring-1 ring-black/10 disabled:opacity-50";
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">{t.hint}</p>
      <div className="flex flex-wrap items-center gap-3">
        <div className="grid h-20 w-20 place-items-center overflow-hidden rounded-2xl bg-black/5">
          {/* eslint-disable-next-line @next/next/no-img-element -- eigen afbeeldings-API */}
          {logo ? <img src={`/api/img/${logo.id}`} alt={t.logo} className="h-full w-full object-contain" /> : <span className="text-2xl">🏪</span>}
        </div>
        <button type="button" disabled={busy} onClick={() => logoInput.current?.click()} className={btn}>{t.addLogo}</button>
        {logo && <button type="button" disabled={busy} onClick={() => window.confirm(t.removeConfirm) && void call({ op: "delete", id: logo.id })} className="min-h-11 rounded-xl px-3 text-sm text-red-700 ring-1 ring-red-200">{t.remove}</button>}
        <input ref={logoInput} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => void upload(e.target.files, "logo")} />
      </div>
      <div>
        <p className="mb-2 font-bold">{t.photos} ({list.length}/8)</p>
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {list.map((p, i) => (
            <li key={p.id} className="overflow-hidden rounded-2xl bg-black/5">
              {/* eslint-disable-next-line @next/next/no-img-element -- eigen afbeeldings-API */}
              <img src={`/api/img/${p.id}`} alt="" className="aspect-[4/3] w-full object-cover" />
              <div className="flex justify-between gap-1 p-1">
                <button type="button" disabled={busy || i === 0} aria-label={t.left} onClick={() => void call({ op: "move", id: p.id, dir: -1 })} className="min-h-9 rounded-lg px-2 disabled:opacity-30">←</button>
                <button type="button" disabled={busy} onClick={() => window.confirm(t.removeConfirm) && void call({ op: "delete", id: p.id })} className="min-h-9 rounded-lg px-2 text-sm text-red-700">{t.remove}</button>
                <button type="button" disabled={busy || i === list.length - 1} aria-label={t.right} onClick={() => void call({ op: "move", id: p.id, dir: 1 })} className="min-h-9 rounded-lg px-2 disabled:opacity-30">→</button>
              </div>
            </li>
          ))}
        </ul>
        <button type="button" disabled={busy || list.length >= 8} onClick={() => photoInput.current?.click()} className={`${btn} mt-2`}>{busy ? t.uploading : t.addPhotos}</button>
        <input ref={photoInput} type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" onChange={(e) => void upload(e.target.files, "photo")} />
      </div>
      {err && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-800">{err}</p>}
    </div>
  );
}
