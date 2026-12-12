"use server";

import { redirect } from "next/navigation";
import { clientIp, endSession, getCurrentUser } from "@/server/auth/session";
import { rateLimit } from "@/server/auth/rate-limit";
import { deleteAccount } from "@/server/auth/account-data";

export type DeleteState = { status: "idle" } | { status: "error"; error: string; businesses?: string[] };

export async function deleteAccountAction(lang: string, _prev: DeleteState, fd: FormData): Promise<DeleteState> {
  const user = await getCurrentUser();
  if (!user) return { status: "error", error: "notLoggedIn" };
  if (fd.get("confirm") !== "on") return { status: "error", error: "confirmRequired" };
  if (!rateLimit(`delete:${user.id}`, 5, 600_000) || !rateLimit(`delete:ip:${await clientIp()}`, 20, 600_000)) return { status: "error", error: "rateLimited" };
  try {
    const r = await deleteAccount(user.id, { password: String(fd.get("password") ?? ""), isAdmin: user.isPlatformAdmin || user.adminNeeds2fa });
    if (!r.ok) return { status: "error", error: r.error, businesses: r.businesses };
  } catch (e) {
    console.error("[account] delete", e);
    return { status: "error", error: "unknown" };
  }
  await endSession();
  redirect(`/${["nl", "tr", "en", "de"].includes(lang) ? lang : "nl"}?deleted=1`);
}
