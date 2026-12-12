"use server";

import { refresh } from "next/cache";
import { getCurrentUser } from "@/server/auth/session";
import { NotAdmin, deleteUserByAdmin, setBusinessStatus, setUserBlocked } from "@/server/admin/service";
import type { FormState } from "@/app/[lang]/business/actions";
import { sendTestMail, type MailErrorKind } from "@/server/mail";

export type TestMailState = { status: "idle" } | { status: "ok"; to: string } | { status: "error"; kind: MailErrorKind | "accessDenied"; message: string };

/** Alleen platformbeheerders: stuurt een testmail naar het eigen adres en toont de fout op het scherm. */
export async function testMailAction(): Promise<TestMailState> {
  const user = await getCurrentUser();
  if (!user?.isPlatformAdmin) return { status: "error", kind: "accessDenied", message: "" };
  const r = await sendTestMail(user.email);
  return r.ok ? { status: "ok", to: user.email } : { status: "error", kind: r.kind, message: r.message };
}

export async function businessStatusAction(_prev: FormState, fd: FormData): Promise<FormState> {
  try {
    const status = fd.get("op") === "activate" ? "active" : "suspended";
    await setBusinessStatus(await getCurrentUser(), String(fd.get("id") ?? ""), status);
    refresh();
    return { status: "ok", message: "saved" };
  } catch (e) {
    if (e instanceof NotAdmin) return { status: "error", error: "accessDenied" };
    console.error("[admin]", e);
    return { status: "error", error: "unknown" };
  }
}

/** Gebruiker blokkeren (met reden) of deblokkeren. */
export async function userBlockAction(_prev: FormState, fd: FormData): Promise<FormState> {
  try {
    if (fd.get("op") === "delete") {
      const r = await deleteUserByAdmin(await getCurrentUser(), String(fd.get("id") ?? ""));
      if (!r.ok) return { status: "error", error: r.error === "self" ? "blockSelf" : r.error === "admin" ? "blockAdmin" : r.error };
      refresh();
      return { status: "ok", message: "saved" };
    }
    const block = fd.get("op") === "block";
    const r = await setUserBlocked(await getCurrentUser(), String(fd.get("id") ?? ""), block, String(fd.get("reason") ?? ""));
    if (r !== "ok") return { status: "error", error: r === "self" ? "blockSelf" : r === "admin" ? "blockAdmin" : "notFound" };
    refresh();
    return { status: "ok", message: "saved" };
  } catch (e) {
    if (e instanceof NotAdmin) return { status: "error", error: "accessDenied" };
    console.error("[admin]", e);
    return { status: "error", error: "unknown" };
  }
}
