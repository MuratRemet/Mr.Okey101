import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, gte, inArray, isNull, lt, gt } from "drizzle-orm";
import { getDb, schema } from "@/server/db";
import type { PublicUser } from "@/server/auth/service";
import { appUrl } from "@/server/auth/service";
import { AccessDenied, InvalidInput, requirePermission } from "@/server/business/service";
import { cleanText, compareLabels } from "@/server/business/labels";
import { sendMail } from "@/server/mail";
import { buildReservationMail, type ReservationMailKind } from "@/server/mail/reservation";
import { hasLocale, defaultLocale } from "@/i18n/config";
import {
  addDays,
  isDate,
  localToUtc,
  overlaps,
  pickTable,
  sanitizeReservationSettings,
  slotsForDay,
  utcToLocal,
  type ReservationSettings,
  type TableForBooking,
} from "./slots";

// Reserveringen. Gasten boeken online (account met bevestigd e-mailadres), de zaak boekt ook telefonisch.
// Een reservering blokkeert een tafel voor een tijdvak; spelen aan tafel (table_sessions) staat daar los van.

const { businesses, venueTables, reservations, users, auditLogs } = schema;
type Status = (typeof schema.reservationStatuses)[number];
const ACTIVE: Status[] = ["requested", "confirmed", "seated"];
const MAX_OPEN_PER_USER = 3;

async function audit(businessId: string, actor: string | null, action: string, id: string, data?: Record<string, unknown>) {
  await getDb().insert(auditLogs).values({ id: randomUUID(), businessId, actorUserId: actor, action, entityType: "reservation", entityId: id, data: data ?? null });
}

async function loadBusiness(businessId: string) {
  const [b] = await getDb().select().from(businesses).where(eq(businesses.id, businessId)).limit(1);
  return b ?? null;
}
const settingsOf = (b: { settings: unknown } | null) => sanitizeReservationSettings((b?.settings as { reservations?: unknown } | null)?.reservations);

async function tablesOf(businessId: string): Promise<TableForBooking[]> {
  const rows = await getDb()
    .select({ id: venueTables.id, label: venueTables.label, seats: venueTables.seats, blocked: venueTables.blocked })
    .from(venueTables)
    .where(and(eq(venueTables.businessId, businessId), isNull(venueTables.archivedAt)));
  return rows.sort((a, b) => compareLabels(a.label, b.label));
}

async function busyBetween(businessId: string, from: Date, to: Date, exceptId?: string) {
  const rows = await getDb()
    .select({ id: reservations.id, tableId: reservations.tableId, start: reservations.startAt, end: reservations.endAt })
    .from(reservations)
    .where(and(eq(reservations.businessId, businessId), inArray(reservations.status, ACTIVE), lt(reservations.startAt, to), gt(reservations.endAt, from)));
  return rows.filter((r) => r.id !== exceptId);
}

// ── Openbaar: boeken ───────────────────────────────────────────────────

export interface BookingInfo {
  id: string;
  name: string;
  timezone: string;
  settings: ReservationSettings;
  maxSeats: number;
  today: string;
}

/** Gegevens voor de boekingspagina, of null als de zaak niet (meer) online reserveringen aanneemt. */
export async function getBookingInfo(businessId: string, now = new Date()): Promise<BookingInfo | null> {
  const b = await loadBusiness(businessId);
  if (!b || b.status !== "active") return null;
  const s = settingsOf(b);
  if (!s.enabled) return null;
  const tables = (await tablesOf(businessId)).filter((t) => !t.blocked);
  if (!tables.length) return null;
  return { id: b.id, name: b.name, timezone: b.timezone, settings: s, maxSeats: Math.max(...tables.map((t) => t.seats)), today: utcToLocal(now, b.timezone).date };
}

/** Begintijden op een dag, met per tijd of er een tafel vrij is voor deze groepsgrootte. */
export async function getAvailability(businessId: string, date: string, party: number, now = new Date()) {
  const info = await getBookingInfo(businessId, now);
  if (!info || !isDate(date) || party < 1 || party > info.settings.maxPartySize) return [];
  const slots = slotsForDay(date, info.settings, info.timezone, now);
  if (!slots.length) return [];
  const tables = await tablesOf(businessId);
  const busy = await busyBetween(businessId, slots[0].start, slots[slots.length - 1].end);
  return slots.map((s) => ({ time: s.time, available: !!pickTable(tables, busy, s.start, s.end, party) }));
}

export type BookResult = { ok: true; id: string; status: Status; table: string } | { ok: false; error: "unverified" | "closed" | "invalid" | "full" | "tooMany" | "partySize" };

export async function createOnlineReservation(
  user: PublicUser,
  businessId: string,
  input: { date: string; time: string; party: number; phone: string; note: string; locale: string },
  now = new Date(),
): Promise<BookResult> {
  if (!user.emailVerified) return { ok: false, error: "unverified" };
  const info = await getBookingInfo(businessId, now);
  if (!info) return { ok: false, error: "closed" };
  const party = Math.floor(Number(input.party));
  if (!Number.isFinite(party) || party < 1 || party > info.settings.maxPartySize) return { ok: false, error: "partySize" };
  const slot = slotsForDay(input.date, info.settings, info.timezone, now).find((s) => s.time === input.time);
  if (!slot) return { ok: false, error: "invalid" };
  const db = getDb();
  const open = await db
    .select({ id: reservations.id })
    .from(reservations)
    .where(and(eq(reservations.userId, user.id), eq(reservations.businessId, businessId), inArray(reservations.status, ["requested", "confirmed"]), gt(reservations.endAt, now)));
  if (open.length >= MAX_OPEN_PER_USER) return { ok: false, error: "tooMany" };

  const id = randomUUID();
  const status: Status = info.settings.autoConfirm ? "confirmed" : "requested";
  const result = await db.transaction(async (tx) => {
    // Zaak vergrendelen: twee gelijktijdige boekingen kunnen zo nooit dezelfde tafel krijgen.
    await tx.select({ id: businesses.id }).from(businesses).where(eq(businesses.id, businessId)).for("update");
    const tables = await tablesOf(businessId);
    const busy = await tx
      .select({ tableId: reservations.tableId, start: reservations.startAt, end: reservations.endAt })
      .from(reservations)
      .where(and(eq(reservations.businessId, businessId), inArray(reservations.status, ACTIVE), lt(reservations.startAt, slot.end), gt(reservations.endAt, slot.start)));
    const table = pickTable(tables, busy, slot.start, slot.end, party);
    if (!table) return null;
    await tx.insert(reservations).values({
      id,
      businessId,
      tableId: table.id,
      userId: user.id,
      name: user.displayName.slice(0, 60),
      phone: cleanText(input.phone, 30) || null,
      partySize: party,
      startAt: slot.start,
      endAt: slot.end,
      status,
      source: "online",
      note: cleanText(input.note, 200) || null,
      createdBy: user.id,
    });
    return table;
  });
  if (!result) return { ok: false, error: "full" };
  await audit(businessId, user.id, "reservation.create", id, { status, party });
  await mailUser(id, status === "confirmed" ? "confirmed" : "requested");
  return { ok: true, id, status, table: result.label };
}

// ── Mijn reserveringen ─────────────────────────────────────────────────

export async function listMyReservations(userId: string, now = new Date()) {
  const rows = await getDb()
    .select({ r: reservations, business: businesses.name, tz: businesses.timezone, table: venueTables.label })
    .from(reservations)
    .innerJoin(businesses, eq(businesses.id, reservations.businessId))
    .leftJoin(venueTables, eq(venueTables.id, reservations.tableId))
    .where(eq(reservations.userId, userId))
    .orderBy(desc(reservations.startAt))
    .limit(50);
  return rows.map(({ r, business, tz, table }) => ({
    id: r.id,
    businessId: r.businessId,
    business,
    table,
    party: r.partySize,
    status: r.status,
    ...utcToLocal(r.startAt, tz),
    end: utcToLocal(r.endAt, tz).time,
    upcoming: r.endAt > now,
    canCancel: (r.status === "requested" || r.status === "confirmed") && r.startAt > now,
  }));
}

export async function cancelMyReservation(userId: string, id: string, now = new Date()) {
  const db = getDb();
  const [r] = await db.select().from(reservations).where(and(eq(reservations.id, id), eq(reservations.userId, userId))).limit(1);
  if (!r || !(r.status === "requested" || r.status === "confirmed") || r.startAt <= now) return false;
  await db.update(reservations).set({ status: "cancelled" }).where(eq(reservations.id, id));
  await audit(r.businessId, userId, "reservation.cancel_by_guest", id);
  return true;
}

// ── Voor de zaak ───────────────────────────────────────────────────────

export interface StaffReservation {
  id: string;
  time: string;
  end: string;
  date: string;
  name: string;
  phone: string | null;
  email: string | null;
  party: number;
  tableId: string | null;
  table: string | null;
  status: Status;
  source: "online" | "staff";
  note: string | null;
}

/** Alle reserveringen van één (lokale) dag, inclusief de nacht tot 06:00. */
export async function getReservationDay(userId: string, businessId: string, date: string) {
  await requirePermission(userId, businessId, "reservations.manage");
  const b = await loadBusiness(businessId);
  if (!b) throw new AccessDenied();
  const tz = b.timezone;
  const day = isDate(date) ? date : utcToLocal(new Date(), tz).date;
  const from = localToUtc(day, "06:00", tz);
  const to = localToUtc(addDays(day, 1), "06:00", tz);
  const rows = await getDb()
    .select({ r: reservations, table: venueTables.label, email: users.email })
    .from(reservations)
    .leftJoin(venueTables, eq(venueTables.id, reservations.tableId))
    .leftJoin(users, eq(users.id, reservations.userId))
    .where(and(eq(reservations.businessId, businessId), gte(reservations.startAt, from), lt(reservations.startAt, to)))
    .orderBy(asc(reservations.startAt));
  return {
    date: day,
    timezone: tz,
    settings: settingsOf(b),
    tables: await tablesOf(businessId),
    bookingUrl: `${appUrl()}/r/${businessId}`,
    reservations: rows.map(({ r, table, email }): StaffReservation => ({
      id: r.id,
      ...utcToLocal(r.startAt, tz),
      end: utcToLocal(r.endAt, tz).time,
      name: r.name,
      phone: r.phone,
      email,
      party: r.partySize,
      tableId: r.tableId,
      table,
      status: r.status,
      source: r.source,
      note: r.note,
    })),
  };
}

/** Telefonische of inloopreservering door de zaak. Openingstijden zijn hier geen harde grens. */
export async function createStaffReservation(
  userId: string,
  businessId: string,
  input: { date: string; time: string; party: number; name: string; phone: string; note: string; tableId: string; durationMinutes?: number },
) {
  await requirePermission(userId, businessId, "reservations.manage");
  const b = await loadBusiness(businessId);
  if (!b) throw new AccessDenied();
  const name = cleanText(input.name, 60);
  if (!name) throw new InvalidInput("nameRequired");
  if (!isDate(input.date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(input.time)) throw new InvalidInput("invalidTime");
  const party = Math.floor(Number(input.party));
  if (!Number.isFinite(party) || party < 1 || party > 50) throw new InvalidInput("partySize");
  const s = settingsOf(b);
  const start = localToUtc(input.date, input.time, b.timezone);
  const end = new Date(start.getTime() + (input.durationMinutes ?? s.durationMinutes) * 60000);
  const id = randomUUID();
  const table = await getDb().transaction(async (tx) => {
    await tx.select({ id: businesses.id }).from(businesses).where(eq(businesses.id, businessId)).for("update");
    const tables = await tablesOf(businessId);
    const busy = await tx
      .select({ tableId: reservations.tableId, start: reservations.startAt, end: reservations.endAt })
      .from(reservations)
      .where(and(eq(reservations.businessId, businessId), inArray(reservations.status, ACTIVE), lt(reservations.startAt, end), gt(reservations.endAt, start)));
    let t: TableForBooking | null;
    if (input.tableId) {
      t = tables.find((x) => x.id === input.tableId) ?? null;
      if (!t) throw new InvalidInput("tableNotFound");
      if (busy.some((x) => x.tableId === t!.id && overlaps(x, { start, end }))) throw new InvalidInput("tableTaken");
    } else {
      t = pickTable(tables, busy, start, end, party);
      if (!t) throw new InvalidInput("full");
    }
    await tx.insert(reservations).values({ id, businessId, tableId: t.id, userId: null, name, phone: cleanText(input.phone, 30) || null, partySize: party, startAt: start, endAt: end, status: "confirmed", source: "staff", note: cleanText(input.note, 200) || null, createdBy: userId });
    return t;
  });
  await audit(businessId, userId, "reservation.create_by_staff", id, { party, table: table.label });
  return { id, table: table.label };
}

const TRANSITIONS: Record<string, { from: Status[]; to: Status; mail?: ReservationMailKind }> = {
  confirm: { from: ["requested"], to: "confirmed", mail: "confirmed" },
  decline: { from: ["requested"], to: "declined", mail: "declined" },
  cancel: { from: ["requested", "confirmed"], to: "cancelled", mail: "cancelled" },
  seat: { from: ["confirmed"], to: "seated" },
  noshow: { from: ["confirmed"], to: "no_show" },
  reopen: { from: ["seated", "no_show"], to: "confirmed" },
};

export async function setReservationStatus(userId: string, businessId: string, id: string, op: string) {
  await requirePermission(userId, businessId, "reservations.manage");
  const tr = TRANSITIONS[op];
  if (!tr) throw new InvalidInput("unknown");
  const db = getDb();
  const [r] = await db.select().from(reservations).where(and(eq(reservations.id, id), eq(reservations.businessId, businessId))).limit(1);
  if (!r) throw new InvalidInput("notFound");
  if (!tr.from.includes(r.status)) throw new InvalidInput("wrongStatus");
  await db.update(reservations).set({ status: tr.to }).where(eq(reservations.id, id));
  await audit(businessId, userId, `reservation.${op}`, id);
  if (tr.mail && r.userId) await mailUser(id, tr.mail);
}

export async function moveReservation(userId: string, businessId: string, id: string, tableId: string) {
  await requirePermission(userId, businessId, "reservations.manage");
  const db = getDb();
  await db.transaction(async (tx) => {
    await tx.select({ id: businesses.id }).from(businesses).where(eq(businesses.id, businessId)).for("update");
    const [r] = await tx.select().from(reservations).where(and(eq(reservations.id, id), eq(reservations.businessId, businessId))).limit(1);
    if (!r) throw new InvalidInput("notFound");
    const [t] = await tx.select().from(venueTables).where(and(eq(venueTables.id, tableId), eq(venueTables.businessId, businessId), isNull(venueTables.archivedAt))).limit(1);
    if (!t) throw new InvalidInput("tableNotFound");
    const clash = await tx
      .select({ id: reservations.id })
      .from(reservations)
      .where(and(eq(reservations.tableId, tableId), inArray(reservations.status, ACTIVE), lt(reservations.startAt, r.endAt), gt(reservations.endAt, r.startAt)));
    if (clash.some((c) => c.id !== id)) throw new InvalidInput("tableTaken");
    await tx.update(reservations).set({ tableId }).where(eq(reservations.id, id));
  });
  await audit(businessId, userId, "reservation.move", id, { tableId });
}

export async function saveReservationSettings(userId: string, businessId: string, raw: unknown) {
  await requirePermission(userId, businessId, "business.edit");
  const b = await loadBusiness(businessId);
  if (!b) throw new AccessDenied();
  const s = sanitizeReservationSettings(raw);
  await getDb().update(businesses).set({ settings: { ...(b.settings ?? {}), reservations: s } }).where(eq(businesses.id, businessId));
  await audit(businessId, userId, "reservation.settings", businessId, { enabled: s.enabled });
  return s;
}

// ── Tafelstatus: welke tafels zijn (bijna) gereserveerd? ─────────────────

export interface TableReservation {
  tableId: string;
  time: string;
  name: string;
  party: number;
  status: Status;
  /** Binnen de 'vasthoudtijd' of al begonnen: de tafel is nu bezet voor deze reservering. */
  holding: boolean;
}

/** Komende reserveringen per tafel (vandaag en de nacht erna), voor het dashboard en de tafelpagina. */
export async function upcomingByTable(businessId: string, now = new Date()): Promise<Map<string, TableReservation>> {
  const b = await loadBusiness(businessId);
  const out = new Map<string, TableReservation>();
  if (!b) return out;
  const s = settingsOf(b);
  const rows = await getDb()
    .select()
    .from(reservations)
    .where(and(eq(reservations.businessId, businessId), inArray(reservations.status, ["requested", "confirmed"]), gt(reservations.endAt, now), lt(reservations.startAt, new Date(now.getTime() + 18 * 3600_000))))
    .orderBy(asc(reservations.startAt));
  for (const r of rows) {
    if (!r.tableId || out.has(r.tableId)) continue;
    out.set(r.tableId, {
      tableId: r.tableId,
      time: utcToLocal(r.startAt, b.timezone).time,
      name: r.name,
      party: r.partySize,
      status: r.status,
      holding: r.status === "confirmed" && r.startAt.getTime() - s.holdMinutes * 60000 <= now.getTime(),
    });
  }
  return out;
}

// ── Mail naar de gast ──────────────────────────────────────────────────

async function mailUser(id: string, kind: ReservationMailKind) {
  try {
    const [row] = await getDb()
      .select({ r: reservations, business: businesses.name, tz: businesses.timezone, email: users.email, locale: users.locale, userName: users.displayName, deleted: users.deletedAt })
      .from(reservations)
      .innerJoin(businesses, eq(businesses.id, reservations.businessId))
      .innerJoin(users, eq(users.id, reservations.userId))
      .where(eq(reservations.id, id))
      .limit(1);
    if (!row || row.deleted) return;
    const loc = hasLocale(row.locale) ? row.locale : defaultLocale;
    const when = utcToLocal(row.r.startAt, row.tz);
    await sendMail(
      buildReservationMail(kind, loc, row.email, {
        name: row.userName,
        business: row.business,
        date: when.date.split("-").reverse().join("-"),
        time: when.time,
        party: String(row.r.partySize),
        link: `${appUrl()}/${loc}/account/reservations`,
      }),
    );
  } catch (e) {
    console.error("[reservations] mail", e);
  }
}

/** Voor de openbare tafelpagina: alleen de tijd, nooit de naam van de gast. */
export async function reservationNoticeForCode(code: string, now = new Date()): Promise<{ time: string; holding: boolean } | null> {
  if (!/^[A-Za-z0-9_-]{16,32}$/.test(code)) return null;
  const [q] = await getDb()
    .select({ tableId: schema.tableQrCodes.tableId, businessId: schema.tableQrCodes.businessId })
    .from(schema.tableQrCodes)
    .where(and(eq(schema.tableQrCodes.code, code), eq(schema.tableQrCodes.active, true)))
    .limit(1);
  if (!q) return null;
  const r = (await upcomingByTable(q.businessId, now)).get(q.tableId);
  // Alleen tonen als het binnen 3 uur begint of de tafel al wordt vastgehouden.
  if (!r || r.status !== "confirmed") return null;
  const [row] = await getDb().select({ start: reservations.startAt }).from(reservations).where(and(eq(reservations.tableId, q.tableId), eq(reservations.status, "confirmed"), gt(reservations.endAt, now))).orderBy(asc(reservations.startAt)).limit(1);
  if (!row || row.start.getTime() - now.getTime() > 3 * 3600_000) return null;
  return { time: r.time, holding: r.holding };
}
