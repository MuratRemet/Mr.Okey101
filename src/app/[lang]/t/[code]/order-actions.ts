"use server";

import { getCurrentUser } from "@/server/auth/session";
import { publishTable } from "@/server/realtime/bus";
import { rateLimit } from "@/server/auth/rate-limit";
import { isDatabaseConfigured } from "@/server/db";
import { InvalidInput, placeOrder } from "@/server/orders/service";

export type OrderResult = { ok: true; totalCents: number } | { ok: false; error: string };

/** Bestelling plaatsen aan deze tafel. Alleen met een bevestigd account; prijzen komen altijd uit de database. */
export async function placeOrderAction(code: string, lines: { itemId: string; quantity: number }[], note: string): Promise<OrderResult> {
  if (!isDatabaseConfigured()) return { ok: false, error: "unavailable" };
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "loginRequired" };
  if (!rateLimit(`order:${user.id}`, 12, 10 * 60_000)) return { ok: false, error: "rateLimited" };
  try {
    const r = await placeOrder(code, user, lines, note);
    await publishTable(code);
    return { ok: true, totalCents: r.totalCents };
  } catch (e) {
    if (e instanceof InvalidInput) return { ok: false, error: e.code };
    console.error("[orders] plaatsen", e);
    return { ok: false, error: "unknown" };
  }
}
