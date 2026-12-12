import { NextResponse } from "next/server";
import { connection } from "next/server";
import { rateLimit } from "@/server/auth/rate-limit";
import { getAvailability } from "@/server/reservations/service";

// Openbaar: vrije tijden voor een dag en groepsgrootte. Geeft geen namen of andere gegevens prijs.
export async function GET(req: Request, ctx: RouteContext<"/api/r/[id]/availability">) {
  await connection();
  const { id } = await ctx.params;
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`avail:${ip}`, 120, 600_000)) return NextResponse.json({ error: "rateLimited" }, { status: 429 });
  const url = new URL(req.url);
  const slots = await getAvailability(id, url.searchParams.get("date") ?? "", Number(url.searchParams.get("party") ?? 2));
  return NextResponse.json({ slots }, { headers: { "cache-control": "no-store" } });
}
