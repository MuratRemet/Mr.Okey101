import { isDatabaseConfigured } from "@/server/db";
import { getViewer } from "@/server/table/identity";
import { getTableState } from "@/server/table/service";

// De tafelapp vraagt hier elke paar seconden de actuele stand op (polling, zie D-006).
export async function GET(_req: Request, ctx: RouteContext<"/api/t/[code]">) {
  const { code } = await ctx.params;
  if (!isDatabaseConfigured()) return Response.json({ error: "unavailable" }, { status: 503 });
  const state = await getTableState(code, await getViewer());
  if (!state) return Response.json({ error: "tableNotFound" }, { status: 404, headers: { "Cache-Control": "no-store" } });
  return Response.json(state, { headers: { "Cache-Control": "no-store" } });
}
