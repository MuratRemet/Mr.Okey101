"use server";

import { getCurrentUser, clientIp } from "@/server/auth/session";
import { publishBusiness } from "@/server/realtime/bus";
import { rateLimit } from "@/server/auth/rate-limit";
import { createOnlineReservation } from "@/server/reservations/service";

export type BookState = { status: "idle" } | { status: "error"; error: string } | { status: "ok"; confirmed: boolean; date: string; time: string; party: number };

export async function bookAction(lang: string, businessId: string, _prev: BookState, fd: FormData): Promise<BookState> {
  const user = await getCurrentUser();
  if (!user) return { status: "error", error: "notLoggedIn" };
  if (!rateLimit(`book:${user.id}`, 10, 3600_000) || !rateLimit(`book:ip:${await clientIp()}`, 30, 3600_000)) return { status: "error", error: "rateLimited" };
  const input = { date: String(fd.get("date") ?? ""), time: String(fd.get("time") ?? ""), party: Number(fd.get("party") ?? 0), phone: String(fd.get("phone") ?? ""), note: String(fd.get("note") ?? ""), locale: lang };
  try {
    const r = await createOnlineReservation(user, businessId, input);
    if (!r.ok) return { status: "error", error: r.error };
    publishBusiness(businessId);
    return { status: "ok", confirmed: r.status === "confirmed", date: input.date, time: input.time, party: input.party };
  } catch (e) {
    console.error("[book]", e);
    return { status: "error", error: "unknown" };
  }
}
