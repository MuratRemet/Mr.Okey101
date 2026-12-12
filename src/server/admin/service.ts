import "server-only";
import { randomUUID } from "node:crypto";
import { and, count, desc, eq, gte, inArray, isNull } from "drizzle-orm";
import { getDb, schema } from "@/server/db";
import type { PublicUser } from "@/server/auth/service";

// Super Admin: overzicht van het hele platform. Elke functie controleert zelf of de gebruiker beheerder is.
const { users, businesses, businessMembers, venueTables, tableSessions, gameSessions, auditLogs } = schema;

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

  const userRows = await db.select().from(users).where(isNull(users.deletedAt)).orderBy(desc(users.createdAt)).limit(50);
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
    users: userRows.map((u) => ({
      id: u.id,
      email: u.email,
      name: u.displayName,
      verified: u.emailVerifiedAt !== null,
      createdAt: u.createdAt.toISOString(),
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
