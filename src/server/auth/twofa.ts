import "server-only";
import { eq } from "drizzle-orm";
import QRCode from "qrcode";
import { getDb, schema } from "@/server/db";
import { audit } from "./service";
import { hashRecovery, looksLikeRecovery, newRecoveryCodes, newSecret, openSecret, otpauthUrl, sealSecret, verifyTotp } from "./totp";

// Tweestapsverificatie aan- en uitzetten en de code controleren. Verplicht voor beheerders, optioneel voor iedereen.

const { users, userSessions } = schema;
type Row = typeof users.$inferSelect;

async function load(userId: string): Promise<Row> {
  const [u] = await getDb().select().from(users).where(eq(users.id, userId)).limit(1);
  if (!u) throw new Error("user");
  return u;
}

/** Stap 1: nieuw geheim maken (nog niet actief) en een QR-code teruggeven om te scannen. */
export async function startSetup(userId: string) {
  const u = await load(userId);
  if (u.totpEnabledAt) return { ok: false as const, error: "alreadyOn" as const };
  const secret = newSecret();
  await getDb().update(users).set({ totpSecret: sealSecret(secret), totpLastStep: null }).where(eq(users.id, userId));
  const url = otpauthUrl(secret, u.email);
  const qr = await QRCode.toDataURL(url, { margin: 1, width: 240 });
  return { ok: true as const, secret: secret.replace(/(.{4})/g, "$1 ").trim(), qr };
}

/** Code (of herstelcode) controleren en de gebruikte stap/herstelcode vastleggen. */
async function check(u: Row, code: string, allowRecovery: boolean): Promise<"totp" | "recovery" | null> {
  if (!u.totpSecret) return null;
  const step = verifyTotp(openSecret(u.totpSecret), code, u.totpLastStep ?? null);
  if (step !== null) {
    await getDb().update(users).set({ totpLastStep: step }).where(eq(users.id, u.id));
    return "totp";
  }
  if (allowRecovery && looksLikeRecovery(code)) {
    const h = hashRecovery(code);
    const list = u.totpRecovery ?? [];
    if (list.includes(h)) {
      await getDb().update(users).set({ totpRecovery: list.filter((x) => x !== h) }).where(eq(users.id, u.id));
      return "recovery";
    }
  }
  return null;
}

const markSession = (sessionId: string) => getDb().update(userSessions).set({ mfaAt: new Date() }).where(eq(userSessions.id, sessionId));

/** Stap 2: eerste code klopt → aan. Geeft eenmalig de herstelcodes terug. */
export async function confirmSetup(userId: string, sessionId: string, code: string) {
  const u = await load(userId);
  if (u.totpEnabledAt) return { ok: false as const, error: "alreadyOn" as const };
  if (!(await check(u, code, false))) return { ok: false as const, error: "badCode" as const };
  const codes = newRecoveryCodes();
  await getDb().update(users).set({ totpEnabledAt: new Date(), totpRecovery: codes.map(hashRecovery) }).where(eq(users.id, userId));
  await markSession(sessionId);
  await audit("user.2fa_enabled", userId);
  return { ok: true as const, codes };
}

/** Bij inloggen: tweede stap. */
export async function verifySecondStep(userId: string, sessionId: string, code: string) {
  const u = await load(userId);
  if (!u.totpEnabledAt) return { ok: false as const, error: "notOn" as const };
  const how = await check(u, code, true);
  if (!how) {
    await audit("user.2fa_failed", userId);
    return { ok: false as const, error: "badCode" as const };
  }
  await markSession(sessionId);
  await audit("user.2fa_verified", userId, { method: how });
  return { ok: true as const, method: how, recoveryLeft: how === "recovery" ? (u.totpRecovery?.length ?? 1) - 1 : null };
}

/** Uitzetten kan alleen met een geldige code. Andere sessies moeten daarna opnieuw inloggen. */
export async function disable(userId: string, sessionId: string, code: string) {
  const u = await load(userId);
  if (!u.totpEnabledAt) return { ok: false as const, error: "notOn" as const };
  if (!(await check(u, code, true))) return { ok: false as const, error: "badCode" as const };
  await getDb().update(users).set({ totpSecret: null, totpEnabledAt: null, totpLastStep: null, totpRecovery: null }).where(eq(users.id, userId));
  await getDb().delete(userSessions).where(eq(userSessions.userId, userId)).then(() => undefined);
  await audit("user.2fa_disabled", userId);
  return { ok: true as const, sessionId };
}

/** Nieuwe herstelcodes (oude vervallen), alleen met een geldige code. */
export async function newRecovery(userId: string, code: string) {
  const u = await load(userId);
  if (!u.totpEnabledAt) return { ok: false as const, error: "notOn" as const };
  if ((await check(u, code, false)) !== "totp") return { ok: false as const, error: "badCode" as const };
  const codes = newRecoveryCodes();
  await getDb().update(users).set({ totpRecovery: codes.map(hashRecovery) }).where(eq(users.id, userId));
  await audit("user.2fa_recovery_renewed", userId);
  return { ok: true as const, codes };
}

export const recoveryLeft = (u: Row) => u.totpRecovery?.length ?? 0;
