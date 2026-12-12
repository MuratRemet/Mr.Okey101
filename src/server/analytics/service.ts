import "server-only";
import { and, eq, gte, inArray } from "drizzle-orm";
import { getDb, schema } from "@/server/db";
import { requirePermission } from "@/server/business/service";
import { addDays, localToUtc, utcToLocal } from "@/server/reservations/slots";
import { buildAnalytics } from "./aggregate";

// Bedrijfscijfers ophalen (alleen eigenaar en manager: recht analytics.view).
const { businesses, bills, orders, orderItems, reservations, loyaltyLedger, gameSessions } = schema;

export async function getBusinessAnalytics(userId: string, businessId: string, days: number, now = new Date()) {
  await requirePermission(userId, businessId, "analytics.view");
  const db = getDb();
  const [b] = await db.select({ tz: businesses.timezone, currency: businesses.currency }).from(businesses).where(eq(businesses.id, businessId)).limit(1);
  const tz = b?.tz ?? "Europe/Amsterdam";
  const since = localToUtc(addDays(utcToLocal(now, tz).date, -(days - 1)), "00:00", tz);
  const [billRows, orderRows, resRows, ledgerRows, gameRows] = await Promise.all([
    db.select({ createdAt: bills.createdAt, totalCents: bills.totalCents }).from(bills).where(and(eq(bills.businessId, businessId), gte(bills.createdAt, since))).limit(50_000),
    db.select({ id: orders.id, createdAt: orders.createdAt, totalCents: orders.totalCents, status: orders.status }).from(orders).where(and(eq(orders.businessId, businessId), gte(orders.createdAt, since))).limit(50_000),
    db.select({ startAt: reservations.startAt, status: reservations.status, partySize: reservations.partySize, source: reservations.source }).from(reservations).where(and(eq(reservations.businessId, businessId), gte(reservations.startAt, since))).limit(50_000),
    db.select({ points: loyaltyLedger.points, reason: loyaltyLedger.reason, userId: loyaltyLedger.userId }).from(loyaltyLedger).where(and(eq(loyaltyLedger.businessId, businessId), gte(loyaltyLedger.createdAt, since))).limit(100_000),
    db.select({ startedAt: gameSessions.startedAt }).from(gameSessions).where(and(eq(gameSessions.businessId, businessId), gte(gameSessions.startedAt, since))).limit(50_000),
  ]);
  const status = new Map(orderRows.map((o) => [o.id, o.status]));
  const items = orderRows.length
    ? await db.select({ orderId: orderItems.orderId, name: orderItems.name, quantity: orderItems.quantity, unitPriceCents: orderItems.unitPriceCents }).from(orderItems).where(inArray(orderItems.orderId, orderRows.map((o) => o.id)))
    : [];
  const a = buildAnalytics(
    {
      bills: billRows,
      orders: orderRows,
      items: items.map((i) => ({ ...i, cancelled: status.get(i.orderId) === "cancelled" })),
      reservations: resRows,
      ledger: ledgerRows,
      games: gameRows,
    },
    tz,
    days,
    now,
  );
  return { ...a, currency: b?.currency ?? "EUR", timezone: tz };
}
