import "server-only";
import { cookies } from "next/headers";
import { hashToken, newToken } from "@/server/auth/crypto";
import { getCurrentUser } from "@/server/auth/session";

// Wie kijkt er naar de tafel? Een ingelogde gebruiker, een gast (herkend aan een gast-cookie op dit toestel), of allebei niet.
const GUEST_COOKIE = "oqtime_guest";

export interface Viewer {
  userId: string | null;
  userName: string | null;
  /** Hash van het gast-cookie; null als dit toestel nog geen gast-cookie heeft. */
  guestHash: string | null;
}

export async function getViewer(): Promise<Viewer> {
  const store = await cookies();
  const guest = store.get(GUEST_COOKIE)?.value;
  const user = await getCurrentUser();
  return { userId: user?.id ?? null, userName: user?.displayName ?? null, guestHash: guest ? hashToken(guest) : null };
}

/** Alleen in Server Actions: zorgt dat dit toestel een gast-cookie heeft en geeft de viewer terug. */
export async function getViewerWithGuest(): Promise<Viewer> {
  const viewer = await getViewer();
  if (viewer.userId || viewer.guestHash) return viewer;
  const token = newToken();
  (await cookies()).set(GUEST_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 365 * 86400,
  });
  return { ...viewer, guestHash: hashToken(token) };
}
