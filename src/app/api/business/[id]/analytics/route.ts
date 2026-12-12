import { NextResponse } from "next/server";
import { getCurrentUser } from "@/server/auth/session";
import { AccessDenied } from "@/server/business/service";
import { getBusinessAnalytics } from "@/server/analytics/service";
import { analyticsCsv } from "@/server/analytics/aggregate";
import { STAT_PERIODS } from "@/server/history/service";

// CSV-export van de bedrijfscijfers (Excel-vriendelijk). Alleen voor wie de cijfers mag zien.
export async function GET(req: Request, ctx: RouteContext<"/api/business/[id]/analytics">) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "notLoggedIn" }, { status: 401 });
  const { id } = await ctx.params;
  const asked = Number(new URL(req.url).searchParams.get("days"));
  const days = (STAT_PERIODS as readonly number[]).includes(asked) ? asked : 30;
  try {
    const a = await getBusinessAnalytics(user.id, id, days);
    const head = ["Periode", `Omzet (${a.currency})`, "Spellen", "Reserveringen"];
    return new NextResponse(analyticsCsv(a, head), {
      headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="oqtime-cijfers-${days}d.csv"`, "cache-control": "no-store" },
    });
  } catch (e) {
    if (e instanceof AccessDenied) return NextResponse.json({ error: "accessDenied" }, { status: 403 });
    throw e;
  }
}
