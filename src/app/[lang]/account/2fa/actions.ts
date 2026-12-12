"use server";

import { redirect } from "next/navigation";
import { getSessionState, clientIp, endSession } from "@/server/auth/session";
import { clearRateLimit, rateLimit } from "@/server/auth/rate-limit";
import { confirmSetup, disable, newRecovery, startSetup, verifySecondStep } from "@/server/auth/twofa";

export type TwofaState =
  | { status: "idle" }
  | { status: "setup"; qr: string; secret: string }
  | { status: "codes"; codes: string[] }
  | { status: "error"; error: "badCode" | "rateLimited" | "notLoggedIn" | "unknown" | "alreadyOn" | "notOn" | "unverified" };

const safeNext = (lang: string, n: unknown) => {
  const s = typeof n === "string" ? n : "";
  return /^\/(nl|tr|en|de)\/[A-Za-z0-9/_-]{0,200}$/.test(s) && !s.includes("//") ? s : `/${["nl", "tr", "en", "de"].includes(lang) ? lang : "nl"}/account`;
};

async function ctx(op: string) {
  const st = await getSessionState();
  if (!st) return { err: { status: "error", error: "notLoggedIn" } as TwofaState };
  // Max. 6 codepogingen per 10 minuten per account en 30 per IP: raden van 6 cijfers is dan kansloos.
  // Na een goede code begint de teller per account opnieuw.
  if (op !== "start" && (!rateLimit(`2fa:u:${st.user.id}`, 6, 600_000) || !rateLimit(`2fa:ip:${await clientIp()}`, 30, 600_000)))
    return { err: { status: "error", error: "rateLimited" } as TwofaState };
  return { st, ok: () => clearRateLimit(`2fa:u:${st.user.id}`) };
}

export async function twofaAction(lang: string, _prev: TwofaState, fd: FormData): Promise<TwofaState> {
  const op = String(fd.get("op") ?? "");
  const code = String(fd.get("code") ?? "").trim().slice(0, 20);
  try {
    const { st, err, ok } = await ctx(op);
    if (err) return err;
    if (op === "start") {
      if (!st.user.emailVerified) return { status: "error", error: "unverified" };
      if (st.twofaEnabled && !st.mfaDone) return { status: "error", error: "notLoggedIn" };
      const r = await startSetup(st.user.id);
      return r.ok ? { status: "setup", qr: r.qr, secret: r.secret } : { status: "error", error: r.error };
    }
    if (op === "confirm") {
      const r = await confirmSetup(st.user.id, st.sessionId, code);
      if (r.ok) ok();
      return r.ok ? { status: "codes", codes: r.codes } : { status: "error", error: r.error };
    }
    if (op === "verify") {
      const r = await verifySecondStep(st.user.id, st.sessionId, code);
      if (!r.ok) return { status: "error", error: r.error };
      ok();
    } else if (op === "recovery") {
      if (!st.mfaDone) return { status: "error", error: "notLoggedIn" };
      const r = await newRecovery(st.user.id, code);
      if (r.ok) ok();
      return r.ok ? { status: "codes", codes: r.codes } : { status: "error", error: r.error };
    } else if (op === "disable") {
      if (!st.mfaDone) return { status: "error", error: "notLoggedIn" };
      const r = await disable(st.user.id, st.sessionId, code);
      if (!r.ok) return { status: "error", error: r.error };
      await endSession();
      redirect(`/${lang}/account/login`);
    } else return { status: "error", error: "unknown" };
  } catch (e) {
    if (e && typeof e === "object" && "digest" in e) throw e; // redirect doorlaten
    console.error("[2fa]", e);
    return { status: "error", error: "unknown" };
  }
  redirect(safeNext(lang, fd.get("next")));
}
