"use server";

import { isDatabaseConfigured } from "@/server/db";
import { rateLimit } from "@/server/auth/rate-limit";
import { getViewerWithGuest } from "@/server/table/identity";
import * as table from "@/server/table/service";
import type { HandSubmission } from "@/server/table/types";
import { publishTable } from "@/server/realtime/bus";

// Alle handelingen aan tafel. De server controleert steeds zelf wie je bent en wat je mag.
export type TableActionResult = { ok: true } | { ok: false; error: string };

async function run(code: string, key: string, fn: (v: Awaited<ReturnType<typeof getViewerWithGuest>>) => Promise<unknown>): Promise<TableActionResult> {
  if (!isDatabaseConfigured()) return { ok: false, error: "unavailable" };
  try {
    const viewer = await getViewerWithGuest();
    const who = viewer.userId ?? viewer.guestHash ?? "anon";
    if (!rateLimit(`table:${key}:${who}`, 60, 60_000)) return { ok: false, error: "tooManyRequests" };
    await fn(viewer);
    await publishTable(code); // seintje naar de andere spelers en het dashboard
    return { ok: true };
  } catch (e) {
    if (e instanceof table.TableError) return { ok: false, error: e.code };
    console.error("[table]", e);
    return { ok: false, error: "unknown" };
  }
}

export async function startSessionAction(code: string, name: string) {
  return run(code, "start", (v) => table.startSession(code, v, name));
}
export async function requestJoinAction(code: string, name: string) {
  return run(code, "join", (v) => table.requestJoin(code, v, name));
}
export async function decideJoinAction(code: string, participantId: string, accept: boolean) {
  return run(code, "decide", (v) => table.decideJoin(code, v, participantId, accept));
}
export async function leaveSessionAction(code: string) {
  return run(code, "leave", (v) => table.leaveSession(code, v));
}
export async function moveSeatAction(code: string, participantId: string, direction: -1 | 1) {
  return run(code, "seat", (v) => table.moveSeat(code, v, participantId, direction));
}
export async function startGameAction(code: string, mode: "teams" | "solo", scoreEntry: "everyone" | "host" = "everyone") {
  return run(code, "startGame", (v) => table.startGame(code, v, mode === "solo" ? "solo" : "teams", scoreEntry === "host" ? "host" : "everyone"));
}
export async function claimHostAction(code: string) {
  return run(code, "claimHost", (v) => table.claimHost(code, v));
}
export async function saveHandAction(code: string, hand: HandSubmission) {
  return run(code, "hand", (v) => table.saveHand(code, v, hand));
}
export async function confirmHandAction(code: string, handId: string) {
  return run(code, "confirm", (v) => table.confirmHand(code, v, handId));
}
export async function endGameAction(code: string) {
  return run(code, "end", (v) => table.endGame(code, v));
}
export async function requestTakeoverAction(code: string, name: string) {
  return run(code, "takeover", (v) => table.requestTakeover(code, v, name));
}
export async function stillPlayingAction(code: string) {
  return run(code, "still", (v) => table.respondStillPlaying(code, v));
}
export async function claimTakeoverAction(code: string) {
  return run(code, "claim", (v) => table.claimTakeover(code, v));
}
