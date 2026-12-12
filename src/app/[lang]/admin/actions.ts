"use server";

import { refresh } from "next/cache";
import { getCurrentUser } from "@/server/auth/session";
import { NotAdmin, setBusinessStatus } from "@/server/admin/service";
import type { FormState } from "@/app/[lang]/business/actions";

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
