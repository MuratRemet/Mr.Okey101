import { NextResponse } from "next/server";
import { getCurrentUser, clientIp } from "@/server/auth/session";
import { rateLimit } from "@/server/auth/rate-limit";
import { isDatabaseConfigured } from "@/server/db";
import { SampleInputError, contributeSample } from "@/server/vision/samples";

// Een speler deelt bewust één beeld van zijn stenen (knop in de camera) om de herkenning te helpen leren.
// Het komt in een wachtrij; beheer controleert het voordat het meetelt. Geen account nodig, wel een limiet.
export async function POST(req: Request) {
  if (!isDatabaseConfigured()) return NextResponse.json({ error: "unavailable" }, { status: 503 });
  if (!rateLimit(`contribute:${await clientIp()}`, 10, 60 * 60_000)) return NextResponse.json({ error: "rateLimited" }, { status: 429 });
  const user = await getCurrentUser();
  try {
    const body = (await req.json()) as Record<string, unknown>;
    await contributeSample(user?.id ?? null, { image: body.image, width: body.width, height: body.height, labels: body.labels });
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof SampleInputError) return NextResponse.json({ error: e.message }, { status: 400 });
    console.error("[vision] bijdrage", e);
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}
