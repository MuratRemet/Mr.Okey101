import "server-only";
import { randomUUID } from "node:crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import { getDb, schema } from "@/server/db";
import type { Locale } from "@/i18n/config";
import { isPlatformAdmin } from "./admin";
import { buildMail } from "@/server/mail/templates";
import { sendMail } from "@/server/mail";
import { DUMMY_PASSWORD_HASH, hashPassword, hashToken, newToken, verifyPassword } from "./crypto";
import {
  normalizeEmail,
  normalizeName,
  validateEmail,
  validateName,
  validatePassword,
  type FieldError,
} from "./validation";

// Alle accountlogica die met de database praat. Geen cookies hier: zie session.ts.

const { users, userSessions, authTokens, auditLogs } = schema;

export const SESSION_DAYS = 30;
const VERIFY_HOURS = 24;
const RESET_HOURS = 1;

export interface PublicUser {
  id: string;
  email: string;
  displayName: string;
  locale: string;
  emailVerified: boolean;
  /** Echte beheerder: rol én (als verplicht) tweestapsverificatie gedaan in deze sessie. */
  isPlatformAdmin: boolean;
  /** Heeft de beheerdersrol, maar moet eerst tweestapsverificatie instellen of de code invoeren. */
  adminNeeds2fa: boolean;
  twofaEnabled: boolean;
}

/** Tweestapsverificatie verplicht voor beheerders, tenzij ADMIN_2FA=off (alleen als noodknop bij Hostinger). */
export const admin2faRequired = () => process.env.ADMIN_2FA?.trim().toLowerCase() !== "off";

export function toPublic(u: typeof users.$inferSelect, mfaDone = false): PublicUser {
  const role = isPlatformAdmin({ email: u.email, emailVerified: u.emailVerifiedAt !== null, dbFlag: u.isPlatformAdmin });
  const twofaEnabled = u.totpEnabledAt !== null;
  const admin = role && (!admin2faRequired() || (twofaEnabled && mfaDone));
  return {
    id: u.id,
    email: u.email,
    displayName: u.displayName,
    locale: u.locale,
    emailVerified: u.emailVerifiedAt !== null,
    isPlatformAdmin: admin,
    adminNeeds2fa: role && !admin,
    twofaEnabled,
  };
}

/** Basisadres voor links in e-mails. Bewust uit een instelling en niet uit het verzoek, zodat niemand de link kan omleiden. */
export function appUrl(): string {
  return (process.env.APP_URL ?? (process.env.NODE_ENV === "production" ? "https://oqtime.muratremet.com" : "http://localhost:3000")).replace(/\/$/, "");
}

export async function audit(action: string, userId: string | null, data?: Record<string, unknown>) {
  await getDb()
    .insert(auditLogs)
    .values({ id: randomUUID(), actorUserId: userId, action, entityType: "user", entityId: userId, data: data ?? null });
}

async function createAuthToken(userId: string, purpose: "verify_email" | "reset_password", hours: number) {
  const token = newToken();
  await getDb()
    .insert(authTokens)
    .values({ id: randomUUID(), userId, purpose, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + hours * 3600_000) });
  return token;
}

/** Zoekt een geldig, ongebruikt token en markeert het als gebruikt. Geeft de gebruikers-id terug, of null. */
async function consumeAuthToken(token: string, purpose: "verify_email" | "reset_password"): Promise<string | null> {
  const db = getDb();
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(authTokens)
      .where(and(eq(authTokens.tokenHash, hashToken(token)), eq(authTokens.purpose, purpose), isNull(authTokens.usedAt), gt(authTokens.expiresAt, new Date())))
      .limit(1)
      .for("update");
    if (!row) return null;
    await tx.update(authTokens).set({ usedAt: new Date() }).where(eq(authTokens.id, row.id));
    return row.userId;
  });
}

export async function sendVerificationMail(user: { id: string; email: string; displayName: string }, locale: Locale) {
  const token = await createAuthToken(user.id, "verify_email", VERIFY_HOURS);
  const link = `${appUrl()}/${locale}/account/verify?token=${encodeURIComponent(token)}`;
  return sendMail(buildMail("verify", locale, user.email, user.displayName, link));
}

export type RegisterResult = { ok: true; userId: string } | { ok: false; error: FieldError | "emailTaken" };

export async function registerUser(input: { email: string; password: string; name: string; locale: Locale }): Promise<RegisterResult> {
  const email = normalizeEmail(input.email);
  const name = normalizeName(input.name);
  const error = validateName(name) ?? validateEmail(email) ?? validatePassword(input.password);
  if (error) return { ok: false, error };

  const db = getDb();
  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  if (existing) return { ok: false, error: "emailTaken" };

  const id = randomUUID();
  try {
    await db.insert(users).values({ id, email, passwordHash: await hashPassword(input.password), displayName: name, locale: input.locale });
  } catch (e) {
    // Twee aanmeldingen tegelijk met hetzelfde adres: de unieke index houdt de tweede tegen.
    if (e instanceof Error && /Duplicate entry/i.test(e.message + String((e as { cause?: unknown }).cause ?? ""))) return { ok: false, error: "emailTaken" };
    throw e;
  }
  await audit("user.register", id);
  await sendVerificationMail({ id, email, displayName: name }, input.locale);
  return { ok: true, userId: id };
}

/** Controleert e-mail en wachtwoord. Duurt even lang voor bestaande en niet-bestaande adressen. */
export class AccountBlocked extends Error {}

/** Wachtwoord controleren. Een geblokkeerd account geeft (pas na een juist wachtwoord) AccountBlocked. */
export async function authenticate(rawEmail: string, password: string): Promise<PublicUser | null> {
  const email = normalizeEmail(rawEmail);
  const [user] = await getDb().select().from(users).where(and(eq(users.email, email), isNull(users.deletedAt))).limit(1);
  const ok = await verifyPassword(password, user?.passwordHash ?? DUMMY_PASSWORD_HASH);
  if (!user || !ok) return null;
  if (user.blockedAt) throw new AccountBlocked();
  return toPublic(user);
}

export async function createSession(userId: string, userAgent: string | null): Promise<{ token: string; expiresAt: Date }> {
  const token = newToken();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400_000);
  await getDb()
    .insert(userSessions)
    .values({ id: randomUUID(), userId, tokenHash: hashToken(token), expiresAt, userAgent: userAgent?.slice(0, 255) ?? null });
  await audit("user.login", userId);
  return { token, expiresAt };
}

/** Sessie + gebruiker, ook als de tweede stap nog niet is gedaan (alleen voor de 2FA-pagina). */
export async function getSessionRow(token: string) {
  const [row] = await getDb()
    .select({ user: users, sessionId: userSessions.id, mfaAt: userSessions.mfaAt })
    .from(userSessions)
    .innerJoin(users, eq(users.id, userSessions.userId))
    .where(and(eq(userSessions.tokenHash, hashToken(token)), gt(userSessions.expiresAt, new Date()), isNull(users.deletedAt), isNull(users.blockedAt)))
    .limit(1);
  return row ?? null;
}

/** De ingelogde gebruiker. Met tweestapsverificatie aan telt de sessie pas na de code als ingelogd. */
export async function getUserBySessionToken(token: string): Promise<PublicUser | null> {
  const row = await getSessionRow(token);
  if (!row) return null;
  const mfaDone = row.mfaAt !== null;
  if (row.user.totpEnabledAt !== null && !mfaDone) return null;
  return toPublic(row.user, mfaDone);
}

export async function deleteSession(token: string) {
  await getDb().delete(userSessions).where(eq(userSessions.tokenHash, hashToken(token)));
}

export async function verifyEmail(token: string): Promise<boolean> {
  const userId = await consumeAuthToken(token, "verify_email");
  if (!userId) return false;
  await getDb().update(users).set({ emailVerifiedAt: new Date() }).where(eq(users.id, userId));
  await audit("user.verify_email", userId);
  return true;
}

/** Stuurt een herstelmail als het adres bestaat. Geeft geen informatie terug over het bestaan van het adres. */
export async function requestPasswordReset(rawEmail: string, locale: Locale): Promise<void> {
  const email = normalizeEmail(rawEmail);
  if (validateEmail(email)) return;
  const [user] = await getDb().select().from(users).where(and(eq(users.email, email), isNull(users.deletedAt))).limit(1);
  if (!user) return;
  const token = await createAuthToken(user.id, "reset_password", RESET_HOURS);
  const link = `${appUrl()}/${locale}/account/reset?token=${encodeURIComponent(token)}`;
  await sendMail(buildMail("reset", locale, user.email, user.displayName, link));
  await audit("user.request_reset", user.id);
}

export type ResetResult = { ok: true } | { ok: false; error: FieldError | "tokenInvalid" };

export async function resetPassword(token: string, newPassword: string): Promise<ResetResult> {
  const error = validatePassword(newPassword);
  if (error) return { ok: false, error };
  const userId = await consumeAuthToken(token, "reset_password");
  if (!userId) return { ok: false, error: "tokenInvalid" };
  const db = getDb();
  // Wie de herstellink heeft, heeft toegang tot de mailbox: dan is het adres ook bevestigd.
  await db.update(users).set({ passwordHash: await hashPassword(newPassword), emailVerifiedAt: new Date() }).where(eq(users.id, userId));
  // Alle bestaande sessies vervallen, ook die van een eventuele indringer.
  await db.delete(userSessions).where(eq(userSessions.userId, userId));
  await audit("user.reset_password", userId);
  return { ok: true };
}
