import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, gte, inArray, isNull, ne } from "drizzle-orm";
import { getDb } from "@/server/db";
import { awardForBill } from "@/server/loyalty/service";
import * as schema from "@/server/db/schema";
import { AccessDenied, InvalidInput, requirePermission } from "@/server/business/service";

// Fase 2: menukaart, bestellen aan tafel en afrekenen. Elke functie controleert zelf de rechten.
// Bestellen kan alleen met een (bevestigd) account (D-009); afrekenen gebeurt bij de kassa/bediening (D-020).

const { businesses, venueTables, tableQrCodes, tableSessions, menuCategories, menuItems, orders, orderItems, bills, auditLogs, users } = schema;

export const MAX_LINES = 30;
export const MAX_QTY = 20;

async function audit(businessId: string, actorUserId: string, action: string, entityType: string, entityId: string, data?: Record<string, unknown>) {
  await getDb().insert(auditLogs).values({ id: randomUUID(), businessId, actorUserId, action, entityType, entityId, data: data ?? null });
}

/** Bedrag in euro's (of andere valuta) uit tekst zoals "3,50" of "3.5" → centen. */
export function parsePrice(raw: string): number | null {
  const t = raw.trim().replace(/[€\s]/g, "").replace(",", ".");
  if (!/^\d{1,5}(\.\d{1,2})?$/.test(t)) return null;
  return Math.round(Number(t) * 100);
}

const cleanName = (v: string, max: number) => v.trim().replace(/\s+/g, " ").slice(0, max);

// ── Menukaart beheren (zaak) ──────────────────────────────────────────

export interface MenuAdmin {
  currency: string;
  ordersEnabled: boolean;
  canManage: boolean;
  categories: { id: string; name: string; items: { id: string; name: string; description: string | null; priceCents: number; available: boolean }[] }[];
}

export async function getMenuAdmin(userId: string, businessId: string): Promise<MenuAdmin> {
  const role = await requirePermission(userId, businessId, "business.view");
  const db = getDb();
  const [biz] = await db.select({ currency: businesses.currency, settings: businesses.settings }).from(businesses).where(eq(businesses.id, businessId)).limit(1);
  const cats = await db.select().from(menuCategories).where(and(eq(menuCategories.businessId, businessId), isNull(menuCategories.archivedAt))).orderBy(asc(menuCategories.sort), asc(menuCategories.createdAt));
  const items = await db.select().from(menuItems).where(and(eq(menuItems.businessId, businessId), isNull(menuItems.archivedAt))).orderBy(asc(menuItems.sort), asc(menuItems.createdAt));
  const { can } = await import("@/server/business/permissions");
  return {
    currency: biz?.currency ?? "EUR",
    ordersEnabled: !!biz?.settings?.ordersEnabled,
    canManage: can(role, "menu.manage"),
    categories: cats.map((c) => ({
      id: c.id,
      name: c.name,
      items: items.filter((i) => i.categoryId === c.id).map((i) => ({ id: i.id, name: i.name, description: i.description, priceCents: i.priceCents, available: i.available })),
    })),
  };
}

export async function createCategory(userId: string, businessId: string, rawName: string) {
  await requirePermission(userId, businessId, "menu.manage");
  const name = cleanName(rawName, 60);
  if (name.length < 2) throw new InvalidInput("nameRequired");
  const db = getDb();
  const existing = await db.select({ id: menuCategories.id }).from(menuCategories).where(and(eq(menuCategories.businessId, businessId), isNull(menuCategories.archivedAt)));
  if (existing.length >= 40) throw new InvalidInput("tooMany");
  await db.insert(menuCategories).values({ id: randomUUID(), businessId, name, sort: existing.length });
}

export async function archiveCategory(userId: string, businessId: string, categoryId: string) {
  await requirePermission(userId, businessId, "menu.manage");
  const db = getDb();
  const live = await db.select({ id: menuItems.id }).from(menuItems).where(and(eq(menuItems.categoryId, categoryId), isNull(menuItems.archivedAt))).limit(1);
  if (live.length) throw new InvalidInput("categoryHasItems");
  await db.update(menuCategories).set({ archivedAt: new Date() }).where(and(eq(menuCategories.id, categoryId), eq(menuCategories.businessId, businessId)));
}

export async function saveItem(
  userId: string,
  businessId: string,
  input: { id?: string; categoryId: string; name: string; description: string; price: string },
) {
  await requirePermission(userId, businessId, "menu.manage");
  const name = cleanName(input.name, 80);
  if (name.length < 2) throw new InvalidInput("nameRequired");
  const priceCents = parsePrice(input.price);
  if (priceCents === null || priceCents > 100_000) throw new InvalidInput("priceInvalid");
  const description = cleanName(input.description ?? "", 200) || null;
  const db = getDb();
  const [cat] = await db.select({ id: menuCategories.id }).from(menuCategories).where(and(eq(menuCategories.id, input.categoryId), eq(menuCategories.businessId, businessId), isNull(menuCategories.archivedAt))).limit(1);
  if (!cat) throw new InvalidInput("categoryRequired");
  if (input.id) {
    await db.update(menuItems).set({ name, description, priceCents, categoryId: cat.id }).where(and(eq(menuItems.id, input.id), eq(menuItems.businessId, businessId)));
  } else {
    const count = await db.select({ id: menuItems.id }).from(menuItems).where(and(eq(menuItems.businessId, businessId), isNull(menuItems.archivedAt)));
    if (count.length >= 300) throw new InvalidInput("tooMany");
    await db.insert(menuItems).values({ id: randomUUID(), businessId, categoryId: cat.id, name, description, priceCents, sort: count.length });
  }
}

export async function setItemAvailable(userId: string, businessId: string, itemId: string, available: boolean) {
  await requirePermission(userId, businessId, "menu.manage");
  await getDb().update(menuItems).set({ available }).where(and(eq(menuItems.id, itemId), eq(menuItems.businessId, businessId)));
}

export async function archiveItem(userId: string, businessId: string, itemId: string) {
  await requirePermission(userId, businessId, "menu.manage");
  await getDb().update(menuItems).set({ archivedAt: new Date() }).where(and(eq(menuItems.id, itemId), eq(menuItems.businessId, businessId)));
}

export async function setOrdersEnabled(userId: string, businessId: string, enabled: boolean) {
  await requirePermission(userId, businessId, "menu.manage");
  const db = getDb();
  const [biz] = await db.select({ settings: businesses.settings }).from(businesses).where(eq(businesses.id, businessId)).limit(1);
  await db.update(businesses).set({ settings: { ...(biz?.settings ?? {}), ordersEnabled: enabled } }).where(eq(businesses.id, businessId));
  await audit(businessId, userId, enabled ? "orders.enabled" : "orders.disabled", "business", businessId);
}

// ── Bestellen aan tafel (speler) ──────────────────────────────────────

async function tableForCode(code: string) {
  if (!/^[A-Za-z0-9_-]{16,32}$/.test(code)) return null;
  const [row] = await getDb()
    .select({ table: venueTables, business: businesses })
    .from(tableQrCodes)
    .innerJoin(venueTables, eq(venueTables.id, tableQrCodes.tableId))
    .innerJoin(businesses, eq(businesses.id, venueTables.businessId))
    .where(and(eq(tableQrCodes.code, code), eq(tableQrCodes.active, true), isNull(venueTables.archivedAt)))
    .limit(1);
  return row ?? null;
}

export interface TableMenu {
  enabled: boolean;
  currency: string;
  categories: { id: string; name: string; items: { id: string; name: string; description: string | null; priceCents: number }[] }[];
}

export async function getMenuForTable(code: string): Promise<TableMenu | null> {
  const t = await tableForCode(code);
  if (!t) return null;
  const enabled = !!t.business.settings?.ordersEnabled && t.business.status === "active" && !t.table.blocked;
  if (!enabled) return { enabled: false, currency: t.business.currency, categories: [] };
  const db = getDb();
  const cats = await db.select().from(menuCategories).where(and(eq(menuCategories.businessId, t.business.id), isNull(menuCategories.archivedAt))).orderBy(asc(menuCategories.sort), asc(menuCategories.createdAt));
  const items = await db
    .select()
    .from(menuItems)
    .where(and(eq(menuItems.businessId, t.business.id), isNull(menuItems.archivedAt), eq(menuItems.available, true)))
    .orderBy(asc(menuItems.sort), asc(menuItems.createdAt));
  return {
    enabled: true,
    currency: t.business.currency,
    categories: cats
      .map((c) => ({ id: c.id, name: c.name, items: items.filter((i) => i.categoryId === c.id).map((i) => ({ id: i.id, name: i.name, description: i.description, priceCents: i.priceCents })) }))
      .filter((c) => c.items.length),
  };
}

export interface MyOrder {
  id: string;
  status: "placed" | "preparing" | "served" | "cancelled";
  createdAt: string;
  totalCents: number;
  paid: boolean;
  note: string | null;
  items: { name: string; quantity: number; unitPriceCents: number }[];
}

/** Mijn bestellingen aan deze tafel van de afgelopen 12 uur. */
export async function getMyOrders(code: string, userId: string): Promise<MyOrder[]> {
  const t = await tableForCode(code);
  if (!t) return [];
  const db = getDb();
  const rows = await db
    .select()
    .from(orders)
    .where(and(eq(orders.tableId, t.table.id), eq(orders.userId, userId), gte(orders.createdAt, new Date(Date.now() - 12 * 3600_000))))
    .orderBy(desc(orders.createdAt))
    .limit(30);
  const lines = rows.length ? await db.select().from(orderItems).where(inArray(orderItems.orderId, rows.map((r) => r.id))) : [];
  return rows.map((o) => ({
    id: o.id,
    status: o.status,
    createdAt: o.createdAt.toISOString(),
    totalCents: o.totalCents,
    paid: !!o.billId,
    note: o.note,
    items: lines.filter((l) => l.orderId === o.id).map((l) => ({ name: l.name, quantity: l.quantity, unitPriceCents: l.unitPriceCents })),
  }));
}

export async function placeOrder(code: string, user: { id: string; displayName: string; emailVerified: boolean }, rawLines: unknown, rawNote: unknown) {
  if (!user.emailVerified) throw new InvalidInput("verifyFirst");
  const t = await tableForCode(code);
  if (!t) throw new InvalidInput("tableUnknown");
  if (!t.business.settings?.ordersEnabled || t.business.status !== "active") throw new InvalidInput("ordersOff");
  if (t.table.blocked) throw new InvalidInput("tableBlocked");
  // regels samenvoegen en controleren
  const want = new Map<string, number>();
  for (const l of Array.isArray(rawLines) ? rawLines.slice(0, MAX_LINES) : []) {
    const id = typeof l?.itemId === "string" ? l.itemId : "";
    const qty = Math.floor(Number(l?.quantity));
    if (!id || !(qty >= 1)) continue;
    want.set(id, Math.min(MAX_QTY, (want.get(id) ?? 0) + qty));
  }
  if (!want.size) throw new InvalidInput("emptyOrder");
  const db = getDb();
  const items = await db
    .select()
    .from(menuItems)
    .where(and(eq(menuItems.businessId, t.business.id), inArray(menuItems.id, [...want.keys()]), isNull(menuItems.archivedAt), eq(menuItems.available, true)));
  if (items.length !== want.size) throw new InvalidInput("itemUnavailable");
  const total = items.reduce((s, i) => s + i.priceCents * want.get(i.id)!, 0);
  const note = typeof rawNote === "string" ? cleanName(rawNote, 200) || null : null;
  // lopende tafelsessie koppelen (bezoek en bestelling blijven aparte dingen)
  const [session] = await db
    .select({ id: tableSessions.id })
    .from(tableSessions)
    .where(and(eq(tableSessions.tableId, t.table.id), inArray(tableSessions.status, ["waiting", "playing"])))
    .limit(1)
    .catch(() => [] as { id: string }[]);
  const id = randomUUID();
  await db.transaction(async (tx) => {
    await tx.insert(orders).values({
      id,
      businessId: t.business.id,
      tableId: t.table.id,
      tableSessionId: session?.id ?? null,
      userId: user.id,
      customerName: cleanName(user.displayName, 40) || "?",
      note,
      totalCents: total,
    });
    await tx.insert(orderItems).values(items.map((i) => ({ id: randomUUID(), orderId: id, menuItemId: i.id, name: i.name, unitPriceCents: i.priceCents, quantity: want.get(i.id)! })));
  });
  return { id, totalCents: total };
}

// ── Bestelscherm en afrekenen (bediening) ─────────────────────────────

export interface BoardOrder {
  id: string;
  tableId: string;
  tableLabel: string;
  customerName: string;
  status: "placed" | "preparing" | "served" | "cancelled";
  createdAt: string;
  totalCents: number;
  note: string | null;
  items: { name: string; quantity: number }[];
}
export interface Board {
  currency: string;
  ordersEnabled: boolean;
  canSettle: boolean;
  open: BoardOrder[];
  tabs: { tableId: string; tableLabel: string; totalCents: number; orders: number }[];
  recentBills: { id: string; tableLabel: string; totalCents: number; createdAt: string; settledBy: string }[];
}

export async function getBoard(userId: string, businessId: string): Promise<Board> {
  const role = await requirePermission(userId, businessId, "orders.handle");
  const db = getDb();
  const [biz] = await db.select({ currency: businesses.currency, settings: businesses.settings }).from(businesses).where(eq(businesses.id, businessId)).limit(1);
  const since = new Date(Date.now() - 24 * 3600_000);
  const rows = await db
    .select({ o: orders, tableLabel: venueTables.label })
    .from(orders)
    .innerJoin(venueTables, eq(venueTables.id, orders.tableId))
    .where(and(eq(orders.businessId, businessId), gte(orders.createdAt, since)))
    .orderBy(asc(orders.createdAt))
    .limit(500);
  const lines = rows.length ? await db.select().from(orderItems).where(inArray(orderItems.orderId, rows.map((r) => r.o.id))) : [];
  const toBoard = (r: (typeof rows)[number]): BoardOrder => ({
    id: r.o.id,
    tableId: r.o.tableId,
    tableLabel: r.tableLabel,
    customerName: r.o.customerName,
    status: r.o.status,
    createdAt: r.o.createdAt.toISOString(),
    totalCents: r.o.totalCents,
    note: r.o.note,
    items: lines.filter((l) => l.orderId === r.o.id).map((l) => ({ name: l.name, quantity: l.quantity })),
  });
  const open = rows.filter((r) => r.o.status === "placed" || r.o.status === "preparing").map(toBoard);
  const unpaid = rows.filter((r) => !r.o.billId && r.o.status !== "cancelled");
  const tabs = new Map<string, { tableId: string; tableLabel: string; totalCents: number; orders: number }>();
  for (const r of unpaid) {
    const t = tabs.get(r.o.tableId) ?? { tableId: r.o.tableId, tableLabel: r.tableLabel, totalCents: 0, orders: 0 };
    t.totalCents += r.o.totalCents;
    t.orders++;
    tabs.set(r.o.tableId, t);
  }
  const recent = await db
    .select({ b: bills, tableLabel: venueTables.label, by: users.displayName })
    .from(bills)
    .innerJoin(venueTables, eq(venueTables.id, bills.tableId))
    .innerJoin(users, eq(users.id, bills.settledBy))
    .where(and(eq(bills.businessId, businessId), gte(bills.createdAt, since)))
    .orderBy(desc(bills.createdAt))
    .limit(20);
  const { can } = await import("@/server/business/permissions");
  return {
    currency: biz?.currency ?? "EUR",
    ordersEnabled: !!biz?.settings?.ordersEnabled,
    canSettle: can(role, "bills.settle"),
    open,
    tabs: [...tabs.values()].sort((a, b) => a.tableLabel.localeCompare(b.tableLabel, undefined, { numeric: true })),
    recentBills: recent.map((r) => ({ id: r.b.id, tableLabel: r.tableLabel, totalCents: r.b.totalCents, createdAt: r.b.createdAt.toISOString(), settledBy: r.by })),
  };
}

const NEXT: Record<string, ("preparing" | "served" | "cancelled")[]> = {
  placed: ["preparing", "served", "cancelled"],
  preparing: ["served", "cancelled"],
  served: [],
  cancelled: [],
};

export async function setOrderStatus(userId: string, businessId: string, orderId: string, status: "preparing" | "served" | "cancelled") {
  await requirePermission(userId, businessId, "orders.handle");
  const db = getDb();
  const [o] = await db.select().from(orders).where(and(eq(orders.id, orderId), eq(orders.businessId, businessId))).limit(1);
  if (!o) throw new InvalidInput("unknown");
  if (!NEXT[o.status].includes(status) || o.billId) throw new InvalidInput("statusInvalid");
  await db.update(orders).set({ status }).where(eq(orders.id, o.id));
  if (status === "cancelled") await audit(businessId, userId, "order.cancel", "order", o.id, { total: o.totalCents });
}

/** Alles wat aan een tafel openstaat afrekenen: maakt één rekening en koppelt de bestellingen eraan. */
export async function settleTable(userId: string, businessId: string, tableId: string) {
  await requirePermission(userId, businessId, "bills.settle");
  const db = getDb();
  const [biz] = await db.select({ currency: businesses.currency }).from(businesses).where(eq(businesses.id, businessId)).limit(1);
  const billId = randomUUID();
  let total = 0;
  await db.transaction(async (tx) => {
    const open = await tx
      .select({ id: orders.id, totalCents: orders.totalCents })
      .from(orders)
      .where(and(eq(orders.businessId, businessId), eq(orders.tableId, tableId), isNull(orders.billId), ne(orders.status, "cancelled")))
      .for("update");
    if (!open.length) throw new InvalidInput("nothingToSettle");
    total = open.reduce((s, o) => s + o.totalCents, 0);
    await tx.insert(bills).values({ id: billId, businessId, tableId, totalCents: total, currency: biz?.currency ?? "EUR", settledBy: userId });
    await tx.update(orders).set({ billId }).where(inArray(orders.id, open.map((o) => o.id)));
  });
  await audit(businessId, userId, "bill.settle", "bill", billId, { tableId, total });
  await awardForBill(businessId, billId);
  return { billId, totalCents: total };
}

export { AccessDenied, InvalidInput };
