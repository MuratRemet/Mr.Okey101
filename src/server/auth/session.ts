import "server-only";
import { cookies, headers } from "next/headers";
import { isDatabaseConfigured } from "@/server/db";
import { createSession, deleteSession, getUserBySessionToken, type PublicUser } from "./service";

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
