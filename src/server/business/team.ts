import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, eq, gt, isNull } from "drizzle-orm";
import { getDb } from "@/server/db";
import * as schema from "@/server/db/schema";
import type { MemberRole } from "@/server/db/schema";
import { hashToken, newToken } from "@/server/auth/crypto";
import { normalizeEmail, validateEmail } from "@/server/auth/validation";
import { appUrl } from "@/server/auth/service";
import { sendMail } from "@/server/mail";
import { buildMail } from "@/server/mail/templates";
import { getDictionary } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/config";
import { AccessDenied, InvalidInput, requirePermission } from "./service";

// Team van een zaak: medewerkers uitnodigen, rol wijzigen, verwijderen.
// Alleen wie "members.manage" heeft (standaard: de eigenaar) mag dit. Alles wordt hier op de server gecontroleerd.

const { businesses, businessMembers, businessInvites, users, auditLogs } = schema;

/** Rollen die je kunt uitnodigen of toekennen. Eigenaar blijft bewust buiten: dat is een aparte, zware handeling. */
export const ASSIGNABLE_ROLES = ["manager", "service"] as const satisfies readonly MemberRole[];
export type AssignableRole = (typeof ASSIGNABLE_ROLES)[number];
export const isAssignable = (r: string): r is AssignableRole => (ASSIGNABLE_ROLES as readonly string[]).includes(r);

export const INVITE_DAYS = 7;
const MAX_OPEN_INVITES = 30;

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: MemberRole;
  isMe: boolean;
  since: string;
}
export interface TeamInvite {
  id: string;
  email: string;
  role: MemberRole;
  expiresAt: string;
}

async function audit(businessId: string, actorUserId: string, action: string, entityId: string, data?: Record<string, unknown>) {
  await getDb().insert(auditLogs).values({ id: randomUUID(), businessId, actorUserId, action, entityType: "business_member", entityId, data: data ?? null });
}

export async function getTeam(userId: string, businessId: string): Promise<{ members: TeamMember[]; invites: TeamInvite[] }> {
  await requirePermission(userId, businessId, "members.manage");
  const db = getDb();
  const members = await db
    .select({ id: businessMembers.id, userId: businessMembers.userId, role: businessMembers.role, since: businessMembers.createdAt, name: users.displayName, email: users.email })
    .from(businessMembers)
    .innerJoin(users, eq(users.id, businessMembers.userId))
    .where(eq(businessMembers.businessId, businessId))
    .orderBy(asc(businessMembers.createdAt));
  const invites = await db
    .select({ id: businessInvites.id, email: businessInvites.email, role: businessInvites.role, expiresAt: businessInvites.expiresAt })
    .from(businessInvites)
    .where(and(eq(businessInvites.businessId, businessId), isNull(businessInvites.acceptedAt), isNull(businessInvites.revokedAt), gt(businessInvites.expiresAt, new Date())))
    .orderBy(asc(businessInvites.createdAt));
  return {
    members: members.map((m) => ({ id: m.id, name: m.name, email: m.email, role: m.role, isMe: m.userId === userId, since: m.since.toISOString() })),
    invites: invites.map((i) => ({ ...i, expiresAt: i.expiresAt.toISOString() })),
  };
}

/** Stuurt een uitnodiging per mail. Geeft terug of de mail verstuurd is. */
export async function inviteMember(userId: string, businessId: string, rawEmail: string, role: string, locale: Locale): Promise<{ mailSent: boolean }> {
  await requirePermission(userId, businessId, "members.manage");
  const email = normalizeEmail(rawEmail);
  if (validateEmail(email)) throw new InvalidInput("emailInvalid");
  if (!isAssignable(role)) throw new InvalidInput("roleInvalid");
  const db = getDb();

  const [existing] = await db
    .select({ id: businessMembers.id })
    .from(businessMembers)
    .innerJoin(users, eq(users.id, businessMembers.userId))
    .where(and(eq(businessMembers.businessId, businessId), eq(users.email, email)))
    .limit(1);
  if (existing) throw new InvalidInput("alreadyMember");

  const open = await db
    .select({ id: businessInvites.id, email: businessInvites.email })
    .from(businessInvites)
    .where(and(eq(businessInvites.businessId, businessId), isNull(businessInvites.acceptedAt), isNull(businessInvites.revokedAt), gt(businessInvites.expiresAt, new Date())));
  if (open.length >= MAX_OPEN_INVITES) throw new InvalidInput("tooManyInvites");

  const [business] = await db.select({ name: businesses.name }).from(businesses).where(eq(businesses.id, businessId)).limit(1);
  const [inviter] = await db.select({ name: users.displayName }).from(users).where(eq(users.id, userId)).limit(1);

  const token = newToken();
  const id = randomUUID();
  await db.transaction(async (tx) => {
    // Een eerdere openstaande uitnodiging voor hetzelfde adres vervalt: alleen de nieuwste link werkt.
    for (const o of open.filter((o) => o.email === email)) {
      await tx.update(businessInvites).set({ revokedAt: new Date() }).where(eq(businessInvites.id, o.id));
    }
    await tx.insert(businessInvites).values({
      id,
      businessId,
      email,
      role,
      tokenHash: hashToken(token),
      invitedBy: userId,
      expiresAt: new Date(Date.now() + INVITE_DAYS * 24 * 3600_000),
    });
  });
  await audit(businessId, userId, "member.invite", id, { email, role });

  const dict = await getDictionary(locale);
  const link = `${appUrl()}/${locale}/invite/${token}`;
  const mailSent = await sendMail(
    buildMail("invite", locale, email, inviter?.name ?? "OQTime", link, { business: business?.name ?? "", role: dict.business.roles[role] }),
  );
  return { mailSent };
}

export async function revokeInvite(userId: string, businessId: string, inviteId: string) {
  await requirePermission(userId, businessId, "members.manage");
  await getDb()
    .update(businessInvites)
    .set({ revokedAt: new Date() })
    .where(and(eq(businessInvites.id, inviteId), eq(businessInvites.businessId, businessId), isNull(businessInvites.acceptedAt)));
  await audit(businessId, userId, "member.invite_revoked", inviteId);
}

async function memberOf(businessId: string, memberId: string) {
  const [m] = await getDb()
    .select()
    .from(businessMembers)
    .where(and(eq(businessMembers.id, memberId), eq(businessMembers.businessId, businessId)))
    .limit(1);
  if (!m) throw new InvalidInput("unknown");
  return m;
}

export async function changeMemberRole(userId: string, businessId: string, memberId: string, role: string) {
  await requirePermission(userId, businessId, "members.manage");
  if (!isAssignable(role)) throw new InvalidInput("roleInvalid");
  const m = await memberOf(businessId, memberId);
  // Eigenaren (ook jezelf) worden hier niet aangepast: zo kan een zaak nooit zonder eigenaar komen.
  if (m.role === "owner") throw new InvalidInput("ownerFixed");
  await getDb().update(businessMembers).set({ role }).where(eq(businessMembers.id, m.id));
  await audit(businessId, userId, "member.role_changed", m.id, { from: m.role, to: role });
}

export async function removeMember(userId: string, businessId: string, memberId: string) {
  await requirePermission(userId, businessId, "members.manage");
  const m = await memberOf(businessId, memberId);
  if (m.role === "owner") throw new InvalidInput("ownerFixed");
  await getDb().delete(businessMembers).where(eq(businessMembers.id, m.id));
  await audit(businessId, userId, "member.removed", m.id, { userId: m.userId, role: m.role });
}

// ── Uitnodiging openen en accepteren (door de genodigde) ──────────────

export type InviteView =
  | { status: "invalid" }
  | { status: "expired" | "used"; businessName: string }
  | { status: "open"; businessName: string; role: MemberRole; email: string };

async function findInvite(token: string) {
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return null;
  const [row] = await getDb()
    .select({ invite: businessInvites, businessName: businesses.name })
    .from(businessInvites)
    .innerJoin(businesses, eq(businesses.id, businessInvites.businessId))
    .where(eq(businessInvites.tokenHash, hashToken(token)))
    .limit(1);
  return row ?? null;
}

export async function viewInvite(token: string): Promise<InviteView> {
  const row = await findInvite(token);
  if (!row || row.invite.revokedAt) return { status: "invalid" };
  if (row.invite.acceptedAt) return { status: "used", businessName: row.businessName };
  if (row.invite.expiresAt.getTime() < Date.now()) return { status: "expired", businessName: row.businessName };
  return { status: "open", businessName: row.businessName, role: row.invite.role, email: row.invite.email };
}

/**
 * Accepteert de uitnodiging voor de ingelogde gebruiker. Het e-mailadres van het account moet gelijk zijn
 * aan het uitgenodigde adres. Omdat de link naar dat adres is gestuurd, telt dit ook als bevestiging van het adres.
 */
export async function acceptInvite(token: string, user: { id: string; email: string }): Promise<string> {
  const row = await findInvite(token);
  if (!row || row.invite.revokedAt) throw new InvalidInput("inviteInvalid");
  if (row.invite.acceptedAt) throw new InvalidInput("inviteUsed");
  if (row.invite.expiresAt.getTime() < Date.now()) throw new InvalidInput("inviteExpired");
  if (normalizeEmail(user.email) !== row.invite.email) throw new InvalidInput("inviteOtherEmail");
  const inv = row.invite;
  const db = getDb();
  await db.transaction(async (tx) => {
    const [already] = await tx
      .select({ id: businessMembers.id })
      .from(businessMembers)
      .where(and(eq(businessMembers.businessId, inv.businessId), eq(businessMembers.userId, user.id)))
      .limit(1);
    if (!already) await tx.insert(businessMembers).values({ id: randomUUID(), businessId: inv.businessId, userId: user.id, role: inv.role });
    await tx.update(businessInvites).set({ acceptedAt: new Date(), acceptedBy: user.id }).where(eq(businessInvites.id, inv.id));
    await tx.update(users).set({ emailVerifiedAt: new Date() }).where(and(eq(users.id, user.id), isNull(users.emailVerifiedAt)));
  });
  await audit(inv.businessId, user.id, "member.invite_accepted", inv.id, { role: inv.role });
  return inv.businessId;
}

export { AccessDenied };
