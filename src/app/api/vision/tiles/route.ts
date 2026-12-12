import { NextResponse } from "next/server";
import { clientIp } from "@/server/auth/session";
import { rateLimit } from "@/server/auth/rate-limit";
import { isVisionConfigured, recognizeTiles } from "@/server/vision";

// POST /api/vision/tiles – foto van je stenen (JPEG/PNG/WebP, max 4 MB) → lijst herkende stenen.
// De foto wordt alleen doorgestuurd voor herkenning en daarna weggegooid (niet opgeslagen, niet gelogd).

const MAX_BYTES = 4 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

/** GET: staat de camera-herkenning aan? (zonder sleutel blijft de knop verborgen) */
export async function GET() {
  return NextResponse.json({ enabled: isVisionConfigured() }, { headers: { "cache-control": "no-store" } });
}

export async function POST(req: Request) {
  if (!isVisionConfigured()) return NextResponse.json({ error: "notConfigured" }, { status: 503 });
  const ip = await clientIp();
  if (!rateLimit(`vision:${ip}`, 20, 60 * 60_000)) return NextResponse.json({ error: "rateLimited" }, { status: 429 });
  let file: File | null = null;
  try {
    const form = await req.formData();
    const f = form.get("photo");
    file = f instanceof File ? f : null;
  } catch {
    file = null;
  }
  if (!file || !(TYPES as readonly string[]).includes(file.type)) return NextResponse.json({ error: "badImage" }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "tooLarge" }, { status: 413 });
  const base64 = Buffer.from(await file.arrayBuffer()).toString("base64");
  const r = await recognizeTiles(base64, file.type as (typeof TYPES)[number]);
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.error === "notConfigured" ? 503 : 502 });
  return NextResponse.json(r.result, { headers: { "cache-control": "no-store" } });
}
