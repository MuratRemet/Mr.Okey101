"use server";

import { refresh } from "next/cache";
import { publish } from "@/server/realtime/bus";
import { getCurrentUser, clientIp } from "@/server/auth/session";
import { rateLimit } from "@/server/auth/rate-limit";
import { registerSelf, withdrawSelf } from "@/server/tournaments/service";
import type { FormState } from "@/app/[lang]/business/actions";

export async function tournamentPlayerAction(id: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) return { status: "error", error: "notLoggedIn" };
  if (!rateLimit(`treg:${user.id}`, 20, 3600_000) || !rateLimit(`treg:ip:${await clientIp()}`, 60, 3600_000)) return { status: "error", error: "rateLimited" };
  if (fd.get("op") === "withdraw") {
    if (!(await withdrawSelf(user, id))) return { status: "error", error: "closed" };
  } else {
    const r = await registerSelf(user, id, { teamName: String(fd.get("teamName") ?? ""), partner: String(fd.get("partner") ?? "") });
    if (!r.ok) return { status: "error", error: r.error };
  }
  publish(`tour:${id}`);
  refresh();
  return { status: "ok", message: "registered" };
}
