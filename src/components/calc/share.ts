"use client";

import { downscale, WORK_SIZE, type RgbaImage } from "@/lib/vision-local";
import type { TileColor } from "@/server/game-engine/tiles";

export type SharedTile = { box: [number, number, number, number] } & ({ color: TileColor; number: number } | { fake: true });

/**
 * Deelt één beeld + wat de app herkende met OQTime (wachtrij voor controle door beheer).
 * Alleen na een bewuste tik van de speler. Vakken moeten in pixels van `img` zijn.
 */
export async function shareForLearning(img: RgbaImage, tiles: SharedTile[]): Promise<boolean> {
  const small = downscale(img, WORK_SIZE);
  const f = small.width / img.width;
  const c = document.createElement("canvas");
  c.width = small.width;
  c.height = small.height;
  c.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(small.data), small.width, small.height), 0, 0);
  const labels = tiles.map((t) => ({
    box: t.box.map((v) => Math.round(v * f)),
    ...("fake" in t ? { kind: "fake" } : { kind: "tile", color: t.color, number: t.number }),
  }));
  if (!labels.length) labels.push({ box: [0, 0, 1, 1], kind: "none" }); // ook "niets herkend" is nuttig om te leren
  const res = await fetch("/api/vision/contribute", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ image: c.toDataURL("image/jpeg", 0.88), width: small.width, height: small.height, labels }),
  }).catch(() => null);
  return !!res?.ok;
}
