import { NextResponse } from "next/server";
import { getCurrentUser } from "@/server/auth/session";
import { AccessDenied } from "@/server/business/service";
import { getPulse } from "@/server/business/pulse";

export async function GET(_req: Request, ctx: RouteContext<"/api/business/[id]/pulse">) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "notLoggedIn" }, { status: 401 });
  const { id } = await ctx.params;
  try {
    return NextResponse.json(await getPulse(user.id, id), { headers: { "cache-control": "no-store" } });
  } catch (e) {
    if (e instanceof AccessDenied) return NextResponse.json({ error: "accessDenied" }, { status: 403 });
    throw e;
  }
}
