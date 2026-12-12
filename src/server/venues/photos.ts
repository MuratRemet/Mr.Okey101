import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, eq, max } from "drizzle-orm";
import { getDb, schema } from "@/server/db";
import { InvalidInput, requirePermission } from "@/server/business/service";
import { sniffImage } from "./image";

// Logo en foto's van een zaak. Opslag in de database, zodat ze een nieuwe deploy overleven.
const { venuePhotos, auditLogs } = schema;
export const MAX_PHOTOS = 8;
export const MAX_BYTES = 900_000;

export interface PhotoMeta {
  id: string;
  kind: "logo" | "photo";
  width: number;
  height: number;
}

export async function listPhotos(businessId: string): Promise<PhotoMeta[]> {
  return getDb()
    .select({ id: venuePhotos.id, kind: venuePhotos.kind, width: venuePhotos.width, height: venuePhotos.height })
    .from(venuePhotos)
    .where(eq(venuePhotos.businessId, businessId))
    .orderBy(asc(venuePhotos.kind), asc(venuePhotos.sort), asc(venuePhotos.createdAt));
}

export async function addPhoto(userId: string, businessId: string, kind: "logo" | "photo", data: Buffer) {
  await requirePermission(userId, businessId, "business.edit");
  if (data.length > MAX_BYTES) throw new InvalidInput("tooLarge");
  const info = sniffImage(data);
  if (!info || info.width < 64 || info.height < 64 || info.width > 4000 || info.height > 4000) throw new InvalidInput("badImage");
  const db = getDb();
  const id = randomUUID();
  await db.transaction(async (tx) => {
    if (kind === "logo") await tx.delete(venuePhotos).where(and(eq(venuePhotos.businessId, businessId), eq(venuePhotos.kind, "logo")));
    else {
      const existing = await tx.select({ id: venuePhotos.id }).from(venuePhotos).where(and(eq(venuePhotos.businessId, businessId), eq(venuePhotos.kind, "photo")));
      if (existing.length >= MAX_PHOTOS) throw new InvalidInput("tooMany");
    }
    const [m] = await tx.select({ s: max(venuePhotos.sort) }).from(venuePhotos).where(eq(venuePhotos.businessId, businessId));
    await tx.insert(venuePhotos).values({ id, businessId, kind, mime: info.mime, width: info.width, height: info.height, bytes: data.length, data, sort: (m?.s ?? 0) + 1, createdBy: userId });
  });
  await db.insert(auditLogs).values({ id: randomUUID(), businessId, actorUserId: userId, action: "business.photo_add", entityType: "photo", entityId: id, data: { kind } });
  return id;
}

export async function deletePhoto(userId: string, businessId: string, id: string) {
  await requirePermission(userId, businessId, "business.edit");
  await getDb().delete(venuePhotos).where(and(eq(venuePhotos.id, id), eq(venuePhotos.businessId, businessId)));
}

/** Foto één plek naar voren of naar achteren schuiven. */
export async function movePhoto(userId: string, businessId: string, id: string, dir: -1 | 1) {
  await requirePermission(userId, businessId, "business.edit");
  const db = getDb();
  const list = await db.select({ id: venuePhotos.id, sort: venuePhotos.sort }).from(venuePhotos).where(and(eq(venuePhotos.businessId, businessId), eq(venuePhotos.kind, "photo"))).orderBy(asc(venuePhotos.sort), asc(venuePhotos.createdAt));
  const i = list.findIndex((p) => p.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  await db.transaction(async (tx) => {
    for (let k = 0; k < list.length; k++) await tx.update(venuePhotos).set({ sort: k + 1 }).where(eq(venuePhotos.id, list[k].id));
  });
}

/** Voor het tonen (openbaar: de id is niet te raden en de foto's horen bij het openbare profiel). */
export async function getPhotoData(id: string) {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  const [p] = await getDb().select({ mime: venuePhotos.mime, data: venuePhotos.data }).from(venuePhotos).where(eq(venuePhotos.id, id)).limit(1);
  return p ?? null;
}
