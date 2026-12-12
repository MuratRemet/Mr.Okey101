import "server-only";
import { randomUUID } from "node:crypto";
import { and, desc, eq, inArray, isNull, ne } from "drizzle-orm";
import { getDb, schema } from "@/server/db";
import { audit } from "./service";
import { hashPassword, newToken, verifyPassword } from "./crypto";
import { getMyHistory } from "@/server/history/service";

// AVG (GDPR): je eigen gegevens downloaden (art. 15/20) en je account verwijderen (art. 17).
// Verwijderen = persoonsgegevens wissen of anonimiseren. Spelscores en bestelbedragen blijven bestaan
// (die horen ook bij medespelers en bij de boekhouding van de zaak), maar zonder jouw naam of e-mail.

const { users, userSessions, authTokens, businesses, businessMembers, businessInvites, sessionParticipants, tableSessions, orders, orderItems, visionSamples, auditLogs } = schema;
export const DELETED_NAME = "—";

/** Alles wat OQTime over deze gebruiker bewaart, als leesbaar JSON. */
export async function exportMyData(userId: string) {
  const db = getDb();
  const [u] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!u) throw new Error("user");
  const [memberships, sessions, participations, myOrders, logs] = await Promise.all([
    db.select({ business: businesses.name, role: businessMembers.role, since: businessMembers.createdAt }).from(businessMembers).innerJoin(businesses, eq(businesses.id, businessMembers.businessId)).where(eq(businessMembers.userId, userId)),
    db.select({ createdAt: userSessions.createdAt, expiresAt: userSessions.expiresAt, device: userSessions.userAgent }).from(userSessions).where(eq(userSessions.userId, userId)).orderBy(desc(userSessions.createdAt)),
    db
      .select({ name: sessionParticipants.displayName, status: sessionParticipants.status, at: sessionParticipants.requestedAt, business: businesses.name })
      .from(sessionParticipants)
      .innerJoin(tableSessions, eq(tableSessions.id, sessionParticipants.tableSessionId))
      .innerJoin(businesses, eq(businesses.id, tableSessions.businessId))
      .where(eq(sessionParticipants.userId, userId))
      .orderBy(desc(sessionParticipants.requestedAt))
      .limit(1000),
    db.select({ id: orders.id, at: orders.createdAt, business: businesses.name, status: orders.status, totalCents: orders.totalCents, note: orders.note }).from(orders).innerJoin(businesses, eq(businesses.id, orders.businessId)).where(eq(orders.userId, userId)).orderBy(desc(orders.createdAt)).limit(1000),
    db.select({ at: auditLogs.createdAt, action: auditLogs.action }).from(auditLogs).where(eq(auditLogs.actorUserId, userId)).orderBy(desc(auditLogs.createdAt)).limit(1000),
  ]);
  const items = myOrders.length ? await db.select().from(orderItems).where(inArray(orderItems.orderId, myOrders.map((o) => o.id))) : [];
  const history = await getMyHistory(userId, 1000).catch(() => null);
  const loyalty = await db
    .select({ at: schema.loyaltyLedger.createdAt, business: businesses.name, points: schema.loyaltyLedger.points, reason: schema.loyaltyLedger.reason, note: schema.loyaltyLedger.note })
    .from(schema.loyaltyLedger)
    .innerJoin(businesses, eq(businesses.id, schema.loyaltyLedger.businessId))
    .where(eq(schema.loyaltyLedger.userId, userId))
    .orderBy(desc(schema.loyaltyLedger.createdAt))
    .limit(2000);
  const reservationRows = await db
    .select({ business: businesses.name, startAt: schema.reservations.startAt, party: schema.reservations.partySize, status: schema.reservations.status, phone: schema.reservations.phone, note: schema.reservations.note })
    .from(schema.reservations)
    .innerJoin(businesses, eq(businesses.id, schema.reservations.businessId))
    .where(eq(schema.reservations.userId, userId))
    .limit(1000);
  await audit("user.export_data", userId);
  return {
    app: "OQTime",
    exportedAt: new Date().toISOString(),
    about: "Alle persoonsgegevens die OQTime over jou bewaart. Wachtwoord en 2FA-geheim staan er bewust niet in.",
    profile: {
      email: u.email,
      name: u.displayName,
      language: u.locale,
      emailVerifiedAt: u.emailVerifiedAt,
      twoStepVerification: u.totpEnabledAt !== null,
      createdAt: u.createdAt,
    },
    businessRoles: memberships,
    loginSessions: sessions,
    tableVisits: participations,
    games: history,
    orders: myOrders.map(({ id, ...o }) => ({ ...o, items: items.filter((i) => i.orderId === id).map((i) => ({ name: i.name, quantity: i.quantity, unitPriceCents: i.unitPriceCents })) })),
    loyaltyPoints: loyalty,
    reservations: reservationRows,
    activityLog: logs,
  };
}

export type DeleteResult = { ok: true } | { ok: false; error: "wrongPassword" | "soleOwner" | "admin"; businesses?: string[] };

/** Zaken waar deze gebruiker de enige eigenaar is: die moeten eerst aan iemand anders (anders is de zaak onbeheerd). */
export async function soleOwnerOf(userId: string): Promise<string[]> {
  const db = getDb();
  const owned = await db.select({ id: businesses.id, name: businesses.name }).from(businessMembers).innerJoin(businesses, eq(businesses.id, businessMembers.businessId)).where(and(eq(businessMembers.userId, userId), eq(businessMembers.role, "owner")));
  if (!owned.length) return [];
  const others = await db
    .select({ businessId: businessMembers.businessId })
    .from(businessMembers)
    .where(and(inArray(businessMembers.businessId, owned.map((b) => b.id)), eq(businessMembers.role, "owner"), ne(businessMembers.userId, userId)));
  return owned.filter((b) => !others.some((o) => o.businessId === b.id)).map((b) => b.name);
}

/**
 * Account verwijderen. Met `password` (zelf verwijderen) wordt het wachtwoord gecontroleerd;
 * zonder (door een beheerder op verzoek) niet. Kan niet ongedaan worden gemaakt.
 */
export async function deleteAccount(userId: string, opts: { password?: string; byAdmin?: string; isAdmin?: boolean }): Promise<DeleteResult> {
  const db = getDb();
  const [u] = await db.select().from(users).where(and(eq(users.id, userId), isNull(users.deletedAt))).limit(1);
  if (!u) return { ok: true };
  if (opts.isAdmin) return { ok: false, error: "admin" };
  if (opts.password !== undefined && !(await verifyPassword(opts.password, u.passwordHash))) return { ok: false, error: "wrongPassword" };
  const sole = await soleOwnerOf(userId);
  if (sole.length) return { ok: false, error: "soleOwner", businesses: sole };

  await db.transaction(async (tx) => {
    await tx
      .update(users)
      .set({
        email: `deleted-${u.id}@deleted.invalid`,
        displayName: DELETED_NAME,
        passwordHash: await hashPassword(newToken()), // niemand kent dit wachtwoord
        emailVerifiedAt: null,
        avatarUrl: null,
        isPlatformAdmin: false,
        totpSecret: null,
        totpEnabledAt: null,
        totpLastStep: null,
        totpRecovery: null,
        blockedAt: null,
        blockedReason: null,
        deletedAt: new Date(),
      })
      .where(eq(users.id, u.id));
    await tx.delete(userSessions).where(eq(userSessions.userId, u.id));
    await tx.delete(authTokens).where(eq(authTokens.userId, u.id));
    await tx.delete(businessMembers).where(eq(businessMembers.userId, u.id));
    await tx.update(businessInvites).set({ revokedAt: new Date() }).where(and(eq(businessInvites.invitedBy, u.id), isNull(businessInvites.acceptedAt), isNull(businessInvites.revokedAt)));
    await tx.update(businessInvites).set({ email: "deleted@deleted.invalid" }).where(eq(businessInvites.email, u.email));
    await tx.update(sessionParticipants).set({ displayName: DELETED_NAME }).where(eq(sessionParticipants.userId, u.id));
    await tx.update(orders).set({ customerName: DELETED_NAME, note: null }).where(eq(orders.userId, u.id));
    await tx.update(schema.reservations).set({ name: DELETED_NAME, phone: null, note: null }).where(eq(schema.reservations.userId, u.id));
    await tx.update(schema.tournamentEntries).set({ name: DELETED_NAME, players: [DELETED_NAME] }).where(eq(schema.tournamentEntries.userId, u.id));
    await tx.update(visionSamples).set({ createdBy: null }).where(eq(visionSamples.createdBy, u.id));
    await tx.insert(auditLogs).values({ id: randomUUID(), actorUserId: opts.byAdmin ?? u.id, action: opts.byAdmin ? "admin.user.delete" : "user.delete", entityType: "user", entityId: u.id });
  });
  return { ok: true };
}
