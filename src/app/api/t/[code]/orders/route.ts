import { NextResponse } from "next/server";
import { getCurrentUser } from "@/server/auth/session";
import { isDatabaseConfigured } from "@/server/db";
import { getMenuForTable, getMyOrders } from "@/server/orders/service";

// GET /api/t/<code>/orders – menukaart van deze tafel + mijn bestellingen (voor de bestelknop in de tafelapp).
export async function GET(_req: Request, ctx: RouteContext<"/api/t/[code]/orders">) {
  const user = await getCurrentUser(); // eerst de cookie: altijd persoonlijk
  const { code } = await ctx.params;
  if (!isDatabaseConfigured()) return NextResponse.json({ menu: null }, { status: 503 });
  const menu = await getMenuForTable(code);
  if (!menu) return NextResponse.json({ menu: null }, { status: 404 });
  const mine = user && menu ? await getMyOrders(code, user.id) : [];
  return NextResponse.json(
    { menu, myOrders: mine, user: user ? { name: user.displayName, verified: user.emailVerified } : null },
    { headers: { "cache-control": "no-store" } },
  );
}
