"use server";

import { refresh } from "next/cache";
import { publishBusiness } from "@/server/realtime/bus";
import { redirect } from "next/navigation";
import { defaultLocale, hasLocale } from "@/i18n/config";
import { isDatabaseConfigured } from "@/server/db";
import { getCurrentUser } from "@/server/auth/session";
import { AccessDenied, InvalidInput } from "@/server/business/service";
import { adjustPoints, redeemReward, saveLoyaltySettings, saveReward, setRewardActive } from "@/server/loyalty/service";
import type { FormState } from "./actions";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "");

export async function loyaltyAction(lang: string, businessId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  let message = "saved";
  try {
    if (!isDatabaseConfigured()) throw new InvalidInput("unavailable");
    const user = await getCurrentUser();
    if (!user) redirect(`/${hasLocale(lang) ? lang : defaultLocale}/account/login`);
    const op = str(fd, "op");
    if (op === "settings")
      await saveLoyaltySettings(user.id, businessId, {
        enabled: fd.get("enabled") === "on",
        pointsPerGame: str(fd, "pointsPerGame"),
        pointsPerWin: str(fd, "pointsPerWin"),
        pointsPerEuro: str(fd, "pointsPerEuro"),
        pointsPerTournament: str(fd, "pointsPerTournament"),
        minHands: str(fd, "minHands"),
        maxGamesPerDay: str(fd, "maxGamesPerDay"),
      });
    else if (op === "addReward") await saveReward(user.id, businessId, { name: str(fd, "name"), cost: Number(str(fd, "cost")) });
    else if (op === "hideReward" || op === "showReward") await setRewardActive(user.id, businessId, str(fd, "id"), op === "showReward");
    else if (op === "redeem") {
      await redeemReward(user.id, businessId, str(fd, "customer"), str(fd, "id"));
      message = "redeemed";
    } else if (op === "adjust") await adjustPoints(user.id, businessId, str(fd, "customer"), Number(str(fd, "points")), str(fd, "note"));
    else throw new InvalidInput("unknown");
  } catch (e) {
    if (e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")) throw e;
    if (e instanceof AccessDenied) return { status: "error", error: "accessDenied" };
    if (e instanceof InvalidInput) return { status: "error", error: e.code };
    console.error("[loyalty]", e);
    return { status: "error", error: "unknown" };
  }
  publishBusiness(businessId);
    refresh();
  return { status: "ok", message };
}
