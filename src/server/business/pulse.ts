import "server-only";
import { and, eq, gt, inArray } from "drizzle-orm";
import { getDb, schema } from "@/server/db";
import { requirePermission } from "./service";

// Kleine samenvatting voor meldingen aan het personeel: wat staat er open dat aandacht vraagt?
const { orders, reservations, takeoverRequests, tableSessions } = schema;

export async function getPulse(userId: string, businessId: string) {
  await requirePermission(userId, businessId, "business.view");
  const db = getDb();
  const [newOrders, pending, takeovers] = await Promise.all([
    db.select({ id: orders.id }).from(orders).where(and(eq(orders.businessId, businessId), eq(orders.status, "placed"))),
    db.select({ id: reservations.id }).from(reservations).where(and(eq(reservations.businessId, businessId), eq(reservations.status, "requested"), gt(reservations.endAt, new Date()))),
    db
      .select({ id: takeoverRequests.id })
      .from(takeoverRequests)
      .innerJoin(tableSessions, eq(tableSessions.id, takeoverRequests.tableSessionId))
      .where(and(eq(tableSessions.businessId, businessId), inArray(takeoverRequests.status, ["open", "still_playing"]))),
  ]);
  return {
    orders: newOrders.map((o) => o.id),
    reservations: pending.map((r) => r.id),
    takeovers: takeovers.map((t) => t.id),
  };
}
