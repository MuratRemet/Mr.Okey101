import "server-only";
import { randomUUID } from "node:crypto";
import { and, count, desc, eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { visionSamples, type VisionLabel } from "@/server/db/schema";

// Leerdata voor de gratis camera-herkenning. Alleen platformbeheerders mogen foto's opslaan, zien of wissen.
// Het "model" (alleen vormkenmerken + getal + kleur, geen foto's) is openbaar: de rekenhulp op elke telefoon gebruikt het.

const COLORS = ["red", "yellow", "blue", "black"] as const;
const MAX_LABELS = 40;
const MAX_IMAGE_CHARS = 3_000_000; // ±2,2 MB JPEG

export class SampleInputError extends Error {}

function cleanLabels(raw: unknown, width: number, height: number): VisionLabel[] {
  if (!Array.isArray(raw)) throw new SampleInputError("labels");
  const out: VisionLabel[] = [];
  for (const item of raw.slice(0, MAX_LABELS)) {
    if (!item || typeof item !== "object") continue;
    const l = item as Record<string, unknown>;
    const box = Array.isArray(l.box) ? l.box.map(Number) : [];
    if (box.length !== 4 || box.some((v) => !Number.isFinite(v))) continue;
    const [x0, y0, x1, y1] = [Math.max(0, box[0]), Math.max(0, box[1]), Math.min(width, box[2]), Math.min(height, box[3])].map(Math.round);
    if (x1 <= x0 || y1 <= y0) continue;
    const kind = l.kind === "fake" || l.kind === "none" ? l.kind : "tile";
    const label: VisionLabel = { box: [x0, y0, x1, y1], kind };
    if (kind === "tile") {
      if (!COLORS.includes(l.color as (typeof COLORS)[number])) continue;
      const n = Number(l.number);
      if (!Number.isInteger(n) || n < 1 || n > 13) continue;
      label.color = l.color as VisionLabel["color"];
      label.number = n;
    }
    if (typeof l.feat === "string" && l.feat.length <= 1000 && /^[A-Za-z0-9+/=]+$/.test(l.feat)) label.feat = l.feat;
    if (Array.isArray(l.rgb) && l.rgb.length === 3) label.rgb = l.rgb.map((v) => Math.max(0, Math.min(255, Math.round(Number(v) || 0)))) as [number, number, number];
    if (l.tileType === "white" || l.tileType === "yellow") label.tileType = l.tileType;
    out.push(label);
  }
  return out;
}

const MAX_PENDING = 300;

/** Bijdrage van een speler (live camera of foto): komt in de wachtrij; telt pas mee na controle door beheer. */
export async function contributeSample(userId: string | null, input: { image: unknown; width: unknown; height: unknown; labels: unknown }) {
  const [{ n }] = await getDb().select({ n: count() }).from(visionSamples).where(eq(visionSamples.status, "pending"));
  if (n >= MAX_PENDING) throw new SampleInputError("queueFull");
  return saveSample(userId, input, "pending", "player");
}

export async function saveSample(
  userId: string | null,
  input: { image: unknown; width: unknown; height: unknown; labels: unknown; replaces?: unknown },
  status: "approved" | "pending" = "approved",
  source = "admin",
) {
  const image = typeof input.image === "string" ? input.image.replace(/^data:image\/jpeg;base64,/, "") : "";
  if (!image || image.length > MAX_IMAGE_CHARS || !/^[A-Za-z0-9+/=]+$/.test(image)) throw new SampleInputError("image");
  const width = Math.round(Number(input.width));
  const height = Math.round(Number(input.height));
  if (!(width > 50 && width <= 4000 && height > 50 && height <= 4000)) throw new SampleInputError("size");
  const labels = cleanLabels(input.labels, width, height);
  if (!labels.length) throw new SampleInputError("labels");
  const id = randomUUID();
  await getDb().insert(visionSamples).values({ id, createdBy: userId, image, width, height, labels, status, source });
  // gecontroleerde bijdrage: de wachtende versie mag weg
  if (status === "approved" && typeof input.replaces === "string" && input.replaces.length <= 36) {
    await getDb().delete(visionSamples).where(and(eq(visionSamples.id, input.replaces), eq(visionSamples.status, "pending")));
  }
  return { id, labels: labels.length };
}

export async function listSamples() {
  const rows = await getDb()
    .select({ id: visionSamples.id, createdAt: visionSamples.createdAt, labels: visionSamples.labels, width: visionSamples.width, height: visionSamples.height, status: visionSamples.status, source: visionSamples.source })
    .from(visionSamples)
    .orderBy(desc(visionSamples.createdAt))
    .limit(500);
  return rows.map((r) => ({
    id: r.id,
    createdAt: r.createdAt.toISOString(),
    status: r.status,
    source: r.source,
    tiles: r.labels.filter((l) => l.kind === "tile").length,
    fakes: r.labels.filter((l) => l.kind === "fake").length,
  }));
}

export async function getSample(id: string) {
  const [row] = await getDb().select().from(visionSamples).where(eq(visionSamples.id, id)).limit(1);
  return row ?? null;
}

export async function deleteSample(id: string) {
  await getDb().delete(visionSamples).where(eq(visionSamples.id, id));
}

export async function exportSamples() {
  return getDb().select().from(visionSamples).orderBy(desc(visionSamples.createdAt)).limit(1000);
}

/** Openbaar model: alleen kenmerken, geen foto's. */
export async function getModel() {
  const rows = await getDb().select({ labels: visionSamples.labels }).from(visionSamples).where(eq(visionSamples.status, "approved")).orderBy(desc(visionSamples.createdAt)).limit(400);
  // s = volgnummer van de foto: stenen op één foto liggen meestal dezelfde kant op (nodig voor de draairichting)
  const examples: { f: string; n: number; c: string; rgb?: [number, number, number]; s: number }[] = [];
  let fakes = 0;
  for (const [s, r] of rows.entries())
    for (const l of r.labels) {
      if (l.kind === "fake") {
        fakes++;
        if (l.feat) examples.push({ f: l.feat, n: 0, c: "black", s }); // n = 0: sahte okey
      }
      if (l.kind === "tile" && l.feat && l.number && l.color) examples.push({ f: l.feat, n: l.number, c: l.color, rgb: l.rgb, s });
      if (examples.length >= 4000) break;
    }
  return { version: 1, examples, fakes };
}
