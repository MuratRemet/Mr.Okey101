import { NextResponse } from "next/server";
import { getCurrentUser } from "@/server/auth/session";
import { isDatabaseConfigured } from "@/server/db";
import { SampleInputError, deleteSample, getSample, listSamples, saveSample } from "@/server/vision/samples";

// Leer-tool: alleen platformbeheerders. GET = lijst (of ?id= één foto), POST = opslaan, DELETE ?id= = wissen.

async function admin() {
  if (!isDatabaseConfigured()) return null;
  const user = await getCurrentUser();
  return user?.isPlatformAdmin ? user : null;
}
const denied = () => NextResponse.json({ error: "accessDenied" }, { status: 403 });

export async function GET(req: Request) {
  if (!(await admin())) return denied();
  const id = new URL(req.url).searchParams.get("id");
  if (id) {
    const s = await getSample(id);
    return s ? NextResponse.json(s, { headers: { "cache-control": "no-store" } }) : NextResponse.json({ error: "notFound" }, { status: 404 });
  }
  return NextResponse.json({ samples: await listSamples() }, { headers: { "cache-control": "no-store" } });
}

export async function POST(req: Request) {
  const user = await admin();
  if (!user) return denied();
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const r = await saveSample(user.id, { image: body.image, width: body.width, height: body.height, labels: body.labels, replaces: body.replaces });
    return NextResponse.json(r);
  } catch (e) {
    if (e instanceof SampleInputError) return NextResponse.json({ error: e.message }, { status: 400 });
    console.error("[vision] opslaan", e);
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  if (!(await admin())) return denied();
  const id = new URL(req.url).searchParams.get("id");
  if (id) await deleteSample(id);
  return NextResponse.json({ ok: true });
}
