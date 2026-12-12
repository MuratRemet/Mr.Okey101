import "server-only";
import { cookies, headers } from "next/headers";
import { io } from "next/cache";
import { isDatabaseConfigured } from "@/server/db";
import { createSession, deleteSession, getSessionRow, getUserBySessionToken, toPublic, type PublicUser } from "./service";

// Sessiecookie: alleen een willekeurig token, onleesbaar voor JavaScript in de browser (httpOnly).
const COOKIE = "oqtime_session";

export async function startSession(userId: string) {
  const ua = (await headers()).get("user-agent");
  const { token, expiresAt } = await createSession(userId, ua);
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function endSession() {
  const store = await cookies();
  const token = store.get(COOKIE)?.value;
  if (token && isDatabaseConfigured()) await deleteSession(token);
  store.delete(COOKIE);
}

/** De ingelogde gebruiker, of null. Leest een cookie: gebruik alleen binnen <Suspense> of in een Server Action. */
export async function getCurrentUser(): Promise<PublicUser | null> {
  // Eerst het cookie lezen: daardoor weet Next.js dat dit per bezoeker verschilt en legt het niets vooraf vast.
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token || !isDatabaseConfigured()) return null;
  await io(); // de sessiecontrole gebruikt de huidige tijd: per verzoek, niet vooraf vastleggen
  try {
    return await getUserBySessionToken(token);
  } catch (error) {
    console.error("[auth] Sessie lezen mislukt:", error instanceof Error ? error.message : error);
    return null;
  }
}

/** IP-adres voor de beperking van pogingen (Hostinger zet het echte adres in x-forwarded-for). */
export async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}

/** Voor de 2FA-pagina: ook een sessie waarvan de tweede stap nog niet is gedaan. */
export async function getSessionState() {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token || !isDatabaseConfigured()) return null;
  await io();
  const row = await getSessionRow(token);
  if (!row) return null;
  const mfaDone = row.mfaAt !== null;
  return {
    sessionId: row.sessionId,
    user: toPublic(row.user, mfaDone),
    email: row.user.email,
    twofaEnabled: row.user.totpEnabledAt !== null,
    mfaDone,
    recoveryLeft: row.user.totpRecovery?.length ?? 0,
  };
}
