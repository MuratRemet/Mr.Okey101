"use server";

import { refresh } from "next/cache";
import { publish, publishBusiness } from "@/server/realtime/bus";
import { redirect } from "next/navigation";
import { defaultLocale, hasLocale } from "@/i18n/config";
import { isDatabaseConfigured } from "@/server/db";
import { getCurrentUser } from "@/server/auth/session";
import { AccessDenied, InvalidInput } from "@/server/business/service";
import {
  addEntry,
  createTournament,
  recordResult,
  removeEntry,
  setMatchTable,
  setTournamentStatus,
  startTournament,
  updateTournament,
  type TournamentInput,
} from "@/server/tournaments/service";
import type { FormState } from "./actions";

// Toernooien beheren. Rechten worden in src/server/tournaments/service.ts gecontroleerd.

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "");
const loc = (lang: string) => (hasLocale(lang) ? lang : defaultLocale);

function input(fd: FormData): TournamentInput {
  return {
    name: str(fd, "name"),
    format: str(fd, "format"),
    teamSize: Number(str(fd, "teamSize")),
    date: str(fd, "date"),
    time: str(fd, "time"),
    maxEntries: Number(str(fd, "maxEntries")),
    info: str(fd, "info"),
    selfRegister: fd.get("selfRegister") === "on",
    lowestWins: fd.get("lowestWins") === "on",
    pointsWin: Number(str(fd, "pointsWin") || 3),
    pointsDraw: Number(str(fd, "pointsDraw") || 1),
    pointsLoss: Number(str(fd, "pointsLoss") || 0),
  };
}

export async function tournamentAction(lang: string, businessId: string, tournamentId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  let goTo: string | null = null;
  try {
    if (!isDatabaseConfigured()) throw new InvalidInput("unavailable");
    const user = await getCurrentUser();
    if (!user) redirect(`/${loc(lang)}/account/login`);
    const op = str(fd, "op");
    const id = tournamentId;
    if (op === "create") {
      const newId = await createTournament(user.id, businessId, input(fd));
      goTo = `/${loc(lang)}/business/${businessId}/tournaments/${newId}`;
    } else if (op === "update") await updateTournament(user.id, id, input(fd));
    else if (op === "open" || op === "close" || op === "cancel" || op === "finish") await setTournamentStatus(user.id, id, op);
    else if (op === "addEntry") await addEntry(user.id, id, { name: str(fd, "name"), players: [str(fd, "p1"), str(fd, "p2")] });
    else if (op === "removeEntry") await removeEntry(user.id, id, str(fd, "id"));
    else if (op === "start") await startTournament(user.id, id, fd.get("draw") === "on");
    else if (op === "result") await recordResult(user.id, id, str(fd, "id"), { scoreA: str(fd, "scoreA"), scoreB: str(fd, "scoreB"), winnerSide: str(fd, "winner"), table: str(fd, "table") });
    else if (op === "table") await setMatchTable(user.id, id, str(fd, "id"), str(fd, "table"));
    else throw new InvalidInput("unknown");
  } catch (e) {
    if (e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")) throw e;
    if (e instanceof AccessDenied) return { status: "error", error: "accessDenied" };
    if (e instanceof InvalidInput) return { status: "error", error: e.code };
    console.error("[tournaments]", e);
    return { status: "error", error: "unknown" };
  }
  if (goTo) redirect(goTo);
  publishBusiness(businessId);
  if (tournamentId) publish(`tour:${tournamentId}`);
  refresh();
  return { status: "ok", message: "saved" };
}
