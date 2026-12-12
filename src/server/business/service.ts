import "server-only";
import { randomBytes, randomUUID } from "node:crypto";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { getDb, schema } from "@/server/db";
import type { BusinessSettings, MemberRole } from "@/server/db/schema";
import { okey101TeamsArena, sanitizeRuleSet101, type RuleSet101 } from "@/server/game-engine";
import { appUrl } from "@/server/auth/service";
import { can, type Permission } from "./permissions";
import { cleanText, compareLabels } from "./labels";

// Zaken, vestigingen, tafels en QR-codes. Elke functie die iets wijzigt krijgt de id van de gebruiker
// en controleert zelf of die dat mag (nooit alleen op het scherm vertrouwen).

const { businesses, businessMembers, locations, venueTables, tableQrCodes, auditLogs } = schema;

export class AccessDenied extends Error {
  constructor() {
    super("Geen toegang");
    this.name = "AccessDenied";
  }
}
export class InvalidInput extends Error {
  constructor(public readonly code: string) {
    super(code);
    this.name = "InvalidInput";
  }
}

export interface BusinessSummary {
  id: string;
  name: string;
  role: MemberRole;
  status: "active" | "suspended";
}

/** Nieuwe willekeurige QR-code: 128 bits, 22 tekens, niet te raden. */
export function newQrCode(): string {
  return randomBytes(16).toString("base64url");
}

export function tableUrl(code: string): string {
  return `${appUrl()}/t/${code}`;
}

async function audit(businessId: string, actorUserId: string, action: string, entityType: string, entityId: string, data?: Record<string, unknown>) {
  await getDb().insert(auditLogs).values({ id: randomUUID(), businessId, actorUserId, action, entityType, entityId, data: data ?? null });
}

export async function getRole(userId: string, businessId: string): Promise<MemberRole | null> {
  const [row] = await getDb()
    .select({ role: businessMembers.role })
    .from(businessMembers)
    .where(and(eq(businessMembers.userId, userId), eq(businessMembers.businessId, businessId)))
    .limit(1);
  return row?.role ?? null;
}

/** Gooit AccessDenied als de gebruiker het recht niet heeft. Geeft de rol terug. */
export async function requirePermission(userId: string, businessId: string, permission: Permission): Promise<MemberRole> {
  const role = await getRole(userId, businessId);
  if (!can(role, permission)) throw new AccessDenied();
  return role!;
}

export async function listMyBusinesses(userId: string): Promise<BusinessSummary[]> {
  const rows = await getDb()
    .select({ id: businesses.id, name: businesses.name, status: businesses.status, role: businessMembers.role })
    .from(businessMembers)
    .innerJoin(businesses, eq(businesses.id, businessMembers.businessId))
    .where(eq(businessMembers.userId, userId));
  return rows.sort((a, b) => a.name.localeCompare(b.name));
}

export async function createBusiness(
  userId: string,
  input: { name: string; locationName: string; city: string; country: string; currency: string; timezone: string; locale: string },
): Promise<string> {
  const name = cleanText(input.name, 120);
  const locationName = cleanText(input.locationName, 120) || name;
  if (name.length < 2) throw new InvalidInput("nameRequired");
  const businessId = randomUUID();
  const locationId = randomUUID();
  await getDb().transaction(async (tx) => {
    await tx.insert(businesses).values({
      id: businessId,
      name,
      country: input.country,
      currency: input.currency,
      timezone: input.timezone,
      defaultLocale: input.locale,
    });
    await tx.insert(businessMembers).values({ id: randomUUID(), businessId, userId, role: "owner" });
    await tx.insert(locations).values({
      id: locationId,
      businessId,
      name: locationName,
      city: cleanText(input.city, 80) || null,
      country: input.country,
      timezone: input.timezone,
    });
  });
  await audit(businessId, userId, "business.create", "business", businessId, { name });
  return businessId;
}

export interface TableView {
  id: string;
  label: string;
  seats: number;
  blocked: boolean;
  qrCode: string | null;
}
export interface LocationView {
  id: string;
  name: string;
  city: string | null;
  tables: TableView[];
}
export interface BusinessOverview {
  id: string;
  name: string;
  country: string;
  currency: string;
  timezone: string;
  status: "active" | "suspended";
  role: MemberRole;
  locations: LocationView[];
}

/** Alles wat het dashboard nodig heeft, alleen voor leden van de zaak. */
export async function getBusinessOverview(userId: string, businessId: string): Promise<BusinessOverview> {
  const role = await requirePermission(userId, businessId, "business.view");
  const db = getDb();
  const [business] = await db.select().from(businesses).where(eq(businesses.id, businessId)).limit(1);
  if (!business) throw new AccessDenied();
  const locs = await db
    .select()
    .from(locations)
    .where(and(eq(locations.businessId, businessId), isNull(locations.archivedAt)));
  const tables = await db
    .select()
    .from(venueTables)
    .where(and(eq(venueTables.businessId, businessId), isNull(venueTables.archivedAt)));
  const codes = tables.length
    ? await db
        .select({ tableId: tableQrCodes.tableId, code: tableQrCodes.code })
        .from(tableQrCodes)
        .where(and(eq(tableQrCodes.businessId, businessId), eq(tableQrCodes.active, true), inArray(tableQrCodes.tableId, tables.map((t) => t.id))))
    : [];
  const codeByTable = new Map(codes.map((c) => [c.tableId, c.code]));
  return {
    id: business.id,
    name: business.name,
    country: business.country,
    currency: business.currency,
    timezone: business.timezone,
    status: business.status,
    role,
    locations: locs
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .map((l) => ({
        id: l.id,
        name: l.name,
        city: l.city,
        tables: tables
          .filter((t) => t.locationId === l.id)
          .sort((a, b) => compareLabels(a.label, b.label))
          .map((t) => ({ id: t.id, label: t.label, seats: t.seats, blocked: t.blocked, qrCode: codeByTable.get(t.id) ?? null })),
      })),
  };
}

export async function createLocation(userId: string, businessId: string, input: { name: string; city: string }) {
  await requirePermission(userId, businessId, "locations.manage");
  const name = cleanText(input.name, 120);
  if (name.length < 2) throw new InvalidInput("nameRequired");
  const [business] = await getDb().select().from(businesses).where(eq(businesses.id, businessId)).limit(1);
  const id = randomUUID();
  await getDb()
    .insert(locations)
    .values({ id, businessId, name, city: cleanText(input.city, 80) || null, country: business.country, timezone: business.timezone });
  await audit(businessId, userId, "location.create", "location", id, { name });
}

async function assertLocationInBusiness(businessId: string, locationId: string) {
  const [loc] = await getDb()
    .select({ id: locations.id })
    .from(locations)
    .where(and(eq(locations.id, locationId), eq(locations.businessId, businessId), isNull(locations.archivedAt)))
    .limit(1);
  if (!loc) throw new AccessDenied();
}

async function assertTableInBusiness(businessId: string, tableId: string) {
  const [table] = await getDb()
    .select()
    .from(venueTables)
    .where(and(eq(venueTables.id, tableId), eq(venueTables.businessId, businessId), isNull(venueTables.archivedAt)))
    .limit(1);
  if (!table) throw new AccessDenied();
  return table;
}

export async function archiveLocation(userId: string, businessId: string, locationId: string) {
  await requirePermission(userId, businessId, "locations.manage");
  await assertLocationInBusiness(businessId, locationId);
  const [active] = await getDb()
    .select({ id: venueTables.id })
    .from(venueTables)
    .where(and(eq(venueTables.locationId, locationId), isNull(venueTables.archivedAt)))
    .limit(1);
  if (active) throw new InvalidInput("locationHasTables");
  await getDb().update(locations).set({ archivedAt: new Date() }).where(eq(locations.id, locationId));
  await audit(businessId, userId, "location.archive", "location", locationId);
}

/** Maakt tafels aan, elk met een eigen QR-code. Bestaande nummers in dezelfde vestiging worden overgeslagen. */
export async function createTables(userId: string, businessId: string, locationId: string, labels: string[], seats = 4) {
  await requirePermission(userId, businessId, "tables.manage");
  await assertLocationInBusiness(businessId, locationId);
  const db = getDb();
  const existing = new Set(
    (
      await db
        .select({ label: venueTables.label })
        .from(venueTables)
        .where(eq(venueTables.locationId, locationId))
    ).map((t) => t.label.toLowerCase()),
  );
  const fresh = labels.filter((l) => !existing.has(l.toLowerCase()));
  if (!fresh.length) throw new InvalidInput("tablesExist");
  await db.transaction(async (tx) => {
    for (const label of fresh) {
      const tableId = randomUUID();
      await tx.insert(venueTables).values({ id: tableId, businessId, locationId, label, seats });
      await tx.insert(tableQrCodes).values({ id: randomUUID(), businessId, tableId, code: newQrCode() });
    }
  });
  await audit(businessId, userId, "tables.create", "location", locationId, { labels: fresh });
  return { created: fresh.length, skipped: labels.length - fresh.length };
}

export async function setTableBlocked(userId: string, businessId: string, tableId: string, blocked: boolean) {
  await requirePermission(userId, businessId, "tables.block");
  await assertTableInBusiness(businessId, tableId);
  await getDb().update(venueTables).set({ blocked }).where(eq(venueTables.id, tableId));
  await audit(businessId, userId, blocked ? "table.block" : "table.unblock", "table", tableId);
}

export async function archiveTable(userId: string, businessId: string, tableId: string) {
  await requirePermission(userId, businessId, "tables.manage");
  await assertTableInBusiness(businessId, tableId);
  const now = new Date();
  await getDb().transaction(async (tx) => {
    await tx.update(venueTables).set({ archivedAt: now }).where(eq(venueTables.id, tableId));
    await tx
      .update(tableQrCodes)
      .set({ active: false, revokedAt: now, revokedBy: userId })
      .where(and(eq(tableQrCodes.tableId, tableId), eq(tableQrCodes.active, true)));
  });
  await audit(businessId, userId, "table.archive", "table", tableId);
}

/** Trekt de huidige QR-code in en maakt een nieuwe. De oude sticker werkt daarna niet meer. */
export async function replaceQrCode(userId: string, businessId: string, tableId: string) {
  await requirePermission(userId, businessId, "qr.manage");
  await assertTableInBusiness(businessId, tableId);
  const now = new Date();
  await getDb().transaction(async (tx) => {
    await tx
      .update(tableQrCodes)
      .set({ active: false, revokedAt: now, revokedBy: userId })
      .where(and(eq(tableQrCodes.tableId, tableId), eq(tableQrCodes.active, true)));
    await tx.insert(tableQrCodes).values({ id: randomUUID(), businessId, tableId, code: newQrCode() });
  });
  await audit(businessId, userId, "qr.replace", "table", tableId);
}

export interface PublicTable {
  businessName: string;
  locationName: string;
  tableLabel: string;
  blocked: boolean;
  businessActive: boolean;
}

/** Wat iedereen te zien krijgt na het scannen van een QR-code. Geen gegevens van spelers of andere tafels. */
export async function getTableByCode(code: string): Promise<PublicTable | null> {
  if (!/^[A-Za-z0-9_-]{16,32}$/.test(code)) return null;
  const [row] = await getDb()
    .select({
      businessName: businesses.name,
      businessStatus: businesses.status,
      locationName: locations.name,
      tableLabel: venueTables.label,
      blocked: venueTables.blocked,
    })
    .from(tableQrCodes)
    .innerJoin(venueTables, eq(venueTables.id, tableQrCodes.tableId))
    .innerJoin(locations, eq(locations.id, venueTables.locationId))
    .innerJoin(businesses, eq(businesses.id, venueTables.businessId))
    .where(and(eq(tableQrCodes.code, code), eq(tableQrCodes.active, true), isNull(venueTables.archivedAt)))
    .limit(1);
  if (!row) return null;
  return {
    businessName: row.businessName,
    locationName: row.locationName,
    tableLabel: row.tableLabel,
    blocked: row.blocked,
    businessActive: row.businessStatus === "active",
  };
}

// ── Instellingen per zaak ──────────────────────────────────────────────

export const SETTING_DEFAULTS = {
  takeoverInactivityMinutes: 10,
  takeoverResponseMinutes: 10,
  waitingSessionExpiryMinutes: 15,
  scoreConfirmationRequired: false,
  calculatorEnabled: true,
  cameraEnabled: true,
};

export interface BusinessSettingsView {
  name: string;
  takeoverInactivityMinutes: number;
  takeoverResponseMinutes: number;
  waitingSessionExpiryMinutes: number;
  scoreConfirmationRequired: boolean;
  calculatorEnabled: boolean;
  cameraEnabled: boolean;
  rules101: RuleSet101;
  canEdit: boolean;
}

/** Regels die een nieuw spel in deze zaak krijgt: eigen regels van de zaak, anders de standaard. */
export function rulesForBusiness(settings: BusinessSettings | null): RuleSet101 {
  return settings?.rules101 ? sanitizeRuleSet101(settings.rules101) : okey101TeamsArena;
}

export async function getBusinessSettings(userId: string, businessId: string): Promise<BusinessSettingsView> {
  const role = await requirePermission(userId, businessId, "business.view");
  const [b] = await getDb().select().from(businesses).where(eq(businesses.id, businessId)).limit(1);
  if (!b) throw new AccessDenied();
  const st = { ...SETTING_DEFAULTS, ...(b.settings ?? {}) };
  return {
    name: b.name,
    takeoverInactivityMinutes: st.takeoverInactivityMinutes,
    takeoverResponseMinutes: st.takeoverResponseMinutes,
    waitingSessionExpiryMinutes: st.waitingSessionExpiryMinutes,
    scoreConfirmationRequired: st.scoreConfirmationRequired,
    calculatorEnabled: st.calculatorEnabled,
    cameraEnabled: st.cameraEnabled,
    rules101: rulesForBusiness(b.settings),
    canEdit: can(role, "business.edit"),
  };
}

const clampInt = (v: unknown, min: number, max: number, fallback: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.floor(n))) : fallback;
};

/** Slaat de instellingen op. Gelden voor nieuwe spellen; lopende spellen houden hun regels. */
export async function updateBusinessSettings(
  userId: string,
  businessId: string,
  input: { name: string; takeoverInactivityMinutes: unknown; takeoverResponseMinutes: unknown; waitingSessionExpiryMinutes: unknown; scoreConfirmationRequired: boolean; calculatorEnabled?: boolean; cameraEnabled?: boolean; rules101: unknown },
) {
  await requirePermission(userId, businessId, "business.edit");
  const name = cleanText(input.name, 120);
  if (name.length < 2) throw new InvalidInput("nameRequired");
  const [b] = await getDb().select().from(businesses).where(eq(businesses.id, businessId)).limit(1);
  const rules = sanitizeRuleSet101(input.rules101);
  const settings: BusinessSettings = {
    ...(b.settings ?? {}),
    takeoverInactivityMinutes: clampInt(input.takeoverInactivityMinutes, 2, 240, SETTING_DEFAULTS.takeoverInactivityMinutes),
    takeoverResponseMinutes: clampInt(input.takeoverResponseMinutes, 1, 120, SETTING_DEFAULTS.takeoverResponseMinutes),
    waitingSessionExpiryMinutes: clampInt(input.waitingSessionExpiryMinutes, 5, 240, SETTING_DEFAULTS.waitingSessionExpiryMinutes),
    scoreConfirmationRequired: input.scoreConfirmationRequired,
    calculatorEnabled: input.calculatorEnabled ?? true,
    cameraEnabled: input.cameraEnabled ?? true,
    rules101: rules.id === okey101TeamsArena.id ? undefined : rules,
  };
  await getDb().update(businesses).set({ name, settings }).where(eq(businesses.id, businessId));
  await audit(businessId, userId, "business.settings", "business", businessId, { rules: rules.id, confirmation: input.scoreConfirmationRequired });
}
