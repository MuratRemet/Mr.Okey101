import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { getDb, schema } from "@/server/db";
import type { BusinessSettings } from "@/server/db/schema";
import { AccessDenied, requirePermission } from "@/server/business/service";
import { sanitizeReservationSettings } from "@/server/reservations/slots";
import { upcomingByTable } from "@/server/reservations/service";
import { listPublicTournaments } from "@/server/tournaments/service";
import { sanitizeLoyalty } from "@/server/loyalty/rules";
import { isOpenNow, sanitizeProfile, type VenueProfile } from "./profile";
import { listPhotos } from "./photos";

// Openbare gids 'Zaken vinden' en het profiel per zaak. Alleen zaken die zelf 'zichtbaar' aanzetten.
// Geeft nooit namen van spelers of gasten prijs: alleen aantallen vrije/bezette tafels.

const { businesses, venueTables, tableSessions, menuCategories, menuItems, loyaltyRewards, auditLogs } = schema;

const profileOf = (s: BusinessSettings | null) => sanitizeProfile(s?.profile);

/** Vrije, bezette en (bijna) gereserveerde tafels per zaak, nu. */
async function liveCounts(businessIds: string[]) {
  const out = new Map<string, { total: number; free: number; playing: number }>();
  if (!businessIds.length) return out;
  const db = getDb();
  const tables = await db
    .select({ id: venueTables.id, businessId: venueTables.businessId, blocked: venueTables.blocked })
    .from(venueTables)
    .where(and(inArray(venueTables.businessId, businessIds), isNull(venueTables.archivedAt)));
  const busy = tables.length
    ? await db
        .select({ tableId: tableSessions.tableId })
        .from(tableSessions)
        .where(and(inArray(tableSessions.tableId, tables.map((t) => t.id)), inArray(tableSessions.status, ["waiting", "playing"])))
    : [];
  const busySet = new Set(busy.map((b) => b.tableId));
  for (const id of businessIds) {
    const own = tables.filter((t) => t.businessId === id);
    const held = await upcomingByTable(id).catch(() => new Map());
    const playing = own.filter((t) => busySet.has(t.id)).length;
    const free = own.filter((t) => !t.blocked && !busySet.has(t.id) && !held.get(t.id)?.holding).length;
    out.set(id, { total: own.length, free, playing });
  }
  return out;
}

export interface VenueCard {
  id: string;
  name: string;
  city: string;
  description: string;
  openNow: boolean;
  tables: { total: number; free: number; playing: number };
  reservations: boolean;
  logo: string | null;
  cover: string | null;
}

/** Zoeken in de gids op naam of plaats (hoofdletterongevoelig). Max. 60 resultaten. */
export async function listVenues(rawQuery: string): Promise<VenueCard[]> {
  const q = rawQuery.trim().toLowerCase().slice(0, 60);
  const rows = await getDb().select().from(businesses).where(eq(businesses.status, "active"));
  const listed = rows
    .map((b) => ({ b, p: profileOf(b.settings) }))
    .filter(({ b, p }) => p.listed && (!q || b.name.toLowerCase().includes(q) || p.city.toLowerCase().includes(q) || p.postalCode.toLowerCase().replace(/\s/g, "").startsWith(q.replace(/\s/g, ""))))
    .slice(0, 60);
  const counts = await liveCounts(listed.map(({ b }) => b.id));
  const ids = listed.map(({ b }) => b.id);
  const pics = ids.length
    ? await getDb()
        .select({ id: schema.venuePhotos.id, businessId: schema.venuePhotos.businessId, kind: schema.venuePhotos.kind, sort: schema.venuePhotos.sort })
        .from(schema.venuePhotos)
        .where(inArray(schema.venuePhotos.businessId, ids))
    : [];
  const pick = (bid: string, kind: "logo" | "photo") => pics.filter((p) => p.businessId === bid && p.kind === kind).sort((a, c) => a.sort - c.sort)[0]?.id ?? null;
  return listed
    .map(({ b, p }) => ({
      id: b.id,
      name: b.name,
      city: p.city,
      description: p.description.slice(0, 160),
      openNow: isOpenNow(p.hours, b.timezone),
      tables: counts.get(b.id) ?? { total: 0, free: 0, playing: 0 },
      reservations: sanitizeReservationSettings(b.settings?.reservations).enabled,
      logo: pick(b.id, "logo"),
      cover: pick(b.id, "photo"),
    }))
    .sort((x, y) => Number(y.openNow) - Number(x.openNow) || y.tables.free - x.tables.free || x.name.localeCompare(y.name));
}

/** Alles voor de profielpagina van één zaak, of null als die niet zichtbaar is. */
export async function getVenue(id: string) {
  const db = getDb();
  const [b] = await db.select().from(businesses).where(eq(businesses.id, id)).limit(1);
  if (!b || b.status !== "active") return null;
  const p = profileOf(b.settings);
  if (!p.listed) return null;
  const counts = (await liveCounts([b.id])).get(b.id)!;
  let menu: { name: string; items: { name: string; description: string | null; priceCents: number }[] }[] = [];
  if (p.showMenu) {
    const cats = await db.select().from(menuCategories).where(and(eq(menuCategories.businessId, b.id), isNull(menuCategories.archivedAt))).orderBy(asc(menuCategories.sort), asc(menuCategories.createdAt));
    const items = await db.select().from(menuItems).where(and(eq(menuItems.businessId, b.id), isNull(menuItems.archivedAt), eq(menuItems.available, true))).orderBy(asc(menuItems.sort), asc(menuItems.createdAt));
    menu = cats.map((c) => ({ name: c.name, items: items.filter((i) => i.categoryId === c.id).map((i) => ({ name: i.name, description: i.description, priceCents: i.priceCents })) })).filter((c) => c.items.length);
  }
  const loyalty = sanitizeLoyalty(b.settings?.loyalty);
  const rewards = loyalty.enabled ? await db.select({ name: loyaltyRewards.name, cost: loyaltyRewards.pointsCost }).from(loyaltyRewards).where(and(eq(loyaltyRewards.businessId, b.id), eq(loyaltyRewards.active, true))).orderBy(asc(loyaltyRewards.pointsCost)) : [];
  const photos = await listPhotos(b.id);
  return {
    id: b.id,
    name: b.name,
    logo: photos.find((x) => x.kind === "logo")?.id ?? null,
    photos: photos.filter((x) => x.kind === "photo").map((x) => x.id),
    currency: b.currency,
    timezone: b.timezone,
    profile: p,
    openNow: isOpenNow(p.hours, b.timezone),
    tables: counts,
    reservations: sanitizeReservationSettings(b.settings?.reservations).enabled,
    tournaments: await listPublicTournaments(b.id).catch(() => []),
    menu,
    loyalty: loyalty.enabled ? { perGame: loyalty.pointsPerGame, perEuro: loyalty.pointsPerEuro, rewards } : null,
  };
}

// ── Beheer door de zaak ────────────────────────────────────────────────

export async function getProfileForEdit(userId: string, businessId: string) {
  await requirePermission(userId, businessId, "business.edit");
  const [b] = await getDb().select().from(businesses).where(eq(businesses.id, businessId)).limit(1);
  if (!b) throw new AccessDenied();
  return { name: b.name, profile: profileOf(b.settings) };
}

export async function saveProfile(userId: string, businessId: string, raw: Partial<VenueProfile>) {
  await requirePermission(userId, businessId, "business.edit");
  const db = getDb();
  const [b] = await db.select({ settings: businesses.settings }).from(businesses).where(eq(businesses.id, businessId)).limit(1);
  if (!b) throw new AccessDenied();
  const p = sanitizeProfile(raw);
  await db.update(businesses).set({ settings: { ...(b.settings ?? {}), profile: p } }).where(eq(businesses.id, businessId));
  await db.insert(auditLogs).values({ id: randomUUID(), businessId, actorUserId: userId, action: "business.profile", entityType: "business", entityId: businessId, data: { listed: p.listed } });
  return p;
}
