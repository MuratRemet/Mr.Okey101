import { NextResponse } from "next/server";
import { getCurrentUser } from "@/server/auth/session";
import { rateLimit } from "@/server/auth/rate-limit";
import { AccessDenied, InvalidInput } from "@/server/business/service";
import { MAX_BYTES, addPhoto, deletePhoto, listPhotos, movePhoto } from "@/server/venues/photos";
import { publishBusiness } from "@/server/realtime/bus";

// Foto's van de zaak beheren (alleen met business.edit; dat controleert de service).
type Body = { op?: string; kind?: string; data?: string; id?: string; dir?: number };

export async function POST(req: Request, ctx: RouteContext<"/api/business/[id]/photos">) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "notLoggedIn" }, { status: 401 });
  if (!rateLimit(`photos:${user.id}`, 60, 600_000)) return NextResponse.json({ error: "rateLimited" }, { status: 429 });
  const { id: businessId } = await ctx.params;
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > MAX_BYTES * 1.4 + 1000) return NextResponse.json({ error: "tooLarge" }, { status: 413 });
  let body: Body;
  try {
    body = (await req.json()) as Body;
  } catch {
    return NextResponse.json({ error: "badImage" }, { status: 400 });
  }
  try {
    if (body.op === "delete" && body.id) await deletePhoto(user.id, businessId, body.id);
    else if (body.op === "move" && body.id) await movePhoto(user.id, businessId, body.id, body.dir === -1 ? -1 : 1);
    else if (body.op === "add" && typeof body.data === "string") {
      const b64 = body.data.replace(/^data:[^,]*,/, "");
      await addPhoto(user.id, businessId, body.kind === "logo" ? "logo" : "photo", Buffer.from(b64, "base64"));
    } else return NextResponse.json({ error: "unknown" }, { status: 400 });
    publishBusiness(businessId);
    return NextResponse.json({ ok: true, photos: await listPhotos(businessId) });
  } catch (e) {
    if (e instanceof AccessDenied) return NextResponse.json({ error: "accessDenied" }, { status: 403 });
    if (e instanceof InvalidInput) return NextResponse.json({ error: e.code }, { status: 400 });
    console.error("[photos]", e);
    return NextResponse.json({ error: "unknown" }, { status: 500 });
  }
}
