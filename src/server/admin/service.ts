import "server-only";
import { randomUUID } from "node:crypto";
import { and, count, desc, eq, gte, inArray, isNull, like, or, max } from "drizzle-orm";
import { isPlatformAdmin } from "@/server/auth/admin";
import { getDb, schema } from "@/server/db";
import type { PublicUser } from "@/server/auth/service";

// Super Admin: overzicht van het hele platform. Elke functie controleert zelf of de gebruiker beheerder is.
const { users, userSessions, businesses, businessMembers, venueTables, tableSessions, gameSessions, auditLogs } = schema;

export class NotAdmin extends Error {
  constructor() {
    super("Geen beheerder");
    this.name = "NotAdmin";
  }
}

function requireAdmin(user: PublicUser | null): asserts user is PublicUser {
  if (!user?.isPlatformAdmin) throw new NotAdmin();
}

export async function getAdminOverview(user: PublicUser | null) {
  requireAdmin(user);
  const db = getDb();
  const since = new Date(Date.now() - 24 * 3600_000);
  const one = async (q: Promise<{ n: number }[]>) => Number((await q)[0]?.n ?? 0);
  const [usersTotal, usersVerified, businessesTotal, tablesTotal, activeSessions, gamesToday] = await Promise.all([
    one(db.select({ n: count() }).from(users).where(isNull(users.deletedAt))),
    one(db.select({ n: count() }).from(users).where(and(isNull(users.deletedAt), gte(users.emailVerifiedAt, new Date(0))))),
    one(db.select({ n: count() }).from(businesses)),
    one(db.select({ n: count() }).from(venueTables).where(isNull(venueTables.archivedAt))),
    one(db.select({ n: count() }).from(tableSessions).where(inArray(tableSessions.status, ["waiting", "playing"]))),
    one(db.select({ n: count() }).from(gameSessions).where(gte(gameSessions.startedAt, since))),
  ]);

  const bizRows = await db.select().from(businesses).orderBy(desc(businesses.createdAt)).limit(200);
  const owners = bizRows.length
    ? await db
        .select({ businessId: businessMembers.businessId, email: users.email })
        .from(businessMembers)
        .innerJoin(users, eq(users.id, businessMembers.userId))
        .where(and(eq(businessMembers.role, "owner"), inArray(businessMembers.businessId, bizRows.map((b) => b.id))))
    : [];
  const tableCounts = bizRows.length
    ? await db
        .select({ businessId: venueTables.businessId, n: count() })
        .from(venueTables)
        .where(and(isNull(venueTables.archivedAt), inArray(venueTables.businessId, bizRows.map((b) => b.id))))
        .groupBy(venueTables.businessId)
    : [];

  const logRows = await db
    .select({ log: auditLogs, businessName: businesses.name, actorEmail: users.email })
    .from(auditLogs)
    .leftJoin(businesses, eq(businesses.id, auditLogs.businessId))
    .leftJoin(users, eq(users.id, auditLogs.actorUserId))
    .orderBy(desc(auditLogs.createdAt))
    .limit(50);

  return {
    stats: { usersTotal, usersVerified, businessesTotal, tablesTotal, activeSessions, gamesToday },
    businesses: bizRows.map((b) => ({
      id: b.id,
      name: b.name,
      country: b.country,
      status: b.status,
      createdAt: b.createdAt.toISOString(),
      owners: owners.filter((o) => o.businessId === b.id).map((o) => o.email),
      tables: Number(tableCounts.find((t) => t.businessId === b.id)?.n ?? 0),
    })),
    logs: logRows.map((r) => ({
      id: r.log.id,
      at: r.log.createdAt.toISOString(),
      action: r.log.action,
      business: r.businessName,
      actor: r.actorEmail,
    })),
  };
}

export async function setBusinessStatus(user: PublicUser | null, businessId: string, status: "active" | "suspended") {
  requireAdmin(user);
  const db = getDb();
  const [b] = await db.select({ id: businesses.id }).from(businesses).where(eq(businesses.id, businessId)).limit(1);
  if (!b) return;
  await db.update(businesses).set({ status }).where(eq(businesses.id, businessId));
  await db.insert(auditLogs).values({
    id: randomUUID(),
    businessId,
    actorUserId: user.id,
    action: status === "suspended" ? "admin.business.suspend" : "admin.business.activate",
    entityType: "business",
    entityId: businessId,
  });
}

// ── Gebruikers zoeken en blokkeren ──────────────────────────────────────

/** Zoeken op e-mail of naam (leeg = nieuwste 50). Toont status, 2FA, rol, zaken en laatste login. */
export async function searchUsers(user: PublicUser | null, rawQuery: string) {
  requireAdmin(user);
  const db = getDb();
  const q = rawQuery.trim().slice(0, 100).replace(/[%_\\]/g, "");
  const where = q ? and(isNull(users.deletedAt), or(like(users.email, `%${q}%`), like(users.displayName, `%${q}%`))) : isNull(users.deletedAt);
  const rows = await db.select().from(users).where(where).orderBy(desc(users.createdAt)).limit(50);
  const ids = rows.map((u) => u.id);
  const [memberships, lastLogins] = ids.length
    ? await Promise.all([
        db.select({ userId: businessMembers.userId, n: count() }).from(businessMembers).where(inArray(businessMembers.userId, ids)).groupBy(businessMembers.userId),
        db.select({ userId: userSessions.userId, last: max(userSessions.createdAt) }).from(userSessions).where(inArray(userSessions.userId, ids)).groupBy(userSessions.userId),
      ])
    : [[], []];
  return rows.map((u) => ({
    id: u.id,
    email: u.email,
    name: u.displayName,
    verified: u.emailVerifiedAt !== null,
    admin: isPlatformAdmin({ email: u.email, emailVerified: u.emailVerifiedAt !== null, dbFlag: u.isPlatformAdmin }),
    twofa: u.totpEnabledAt !== null,
    blocked: u.blockedAt !== null,
    blockedReason: u.blockedReason,
    businesses: Number(memberships.find((m) => m.userId === u.id)?.n ?? 0),
    lastLogin: lastLogins.find((l) => l.userId === u.id)?.last?.toISOString() ?? null,
    createdAt: u.createdAt.toISOString(),
  }));
}

export type BlockResult = "ok" | "notFound" | "self" | "admin";

/** Blokkeren of deblokkeren. Een beheerder kan zichzelf en andere beheerders niet blokkeren. */
export async function setUserBlocked(user: PublicUser | null, targetId: string, blocked: boolean, reason = ""): Promise<BlockResult> {
  requireAdmin(user);
  const db = getDb();
  const [t] = await db.select().from(users).where(and(eq(users.id, targetId), isNull(users.deletedAt))).limit(1);
  if (!t) return "notFound";
  if (t.id === user.id) return "self";
  if (blocked && isPlatformAdmin({ email: t.email, emailVerified: t.emailVerifiedAt !== null, dbFlag: t.isPlatformAdmin })) return "admin";
  await db
    .update(users)
    .set(blocked ? { blockedAt: new Date(), blockedReason: reason.trim().slice(0, 200) || null } : { blockedAt: null, blockedReason: null })
    .where(eq(users.id, t.id));
  if (blocked) await db.delete(userSessions).where(eq(userSessions.userId, t.id)); // direct overal uitgelogd
  await db.insert(auditLogs).values({
    id: randomUUID(),
    actorUserId: user.id,
    action: blocked ? "admin.user.block" : "admin.user.unblock",
    entityType: "user",
    entityId: t.id,
    reason: blocked ? reason.trim().slice(0, 200) || null : null,
  });
  return "ok";
}

/** Account verwijderen op verzoek (AVG), bijvoorbeeld als iemand het per e-mail vraagt. */
export async function deleteUserByAdmin(user: PublicUser | null, targetId: string) {
  requireAdmin(user);
  if (targetId === user.id) return { ok: false as const, error: "self" as const };
  const [t] = await getDb().select().from(users).where(eq(users.id, targetId)).limit(1);
  if (!t) return { ok: false as const, error: "notFound" as const };
  const { deleteAccount } = await import("@/server/auth/account-data");
  return deleteAccount(targetId, { byAdmin: user.id, isAdmin: isPlatformAdmin({ email: t.email, emailVerified: t.emailVerifiedAt !== null, dbFlag: t.isPlatformAdmin }) });
}

