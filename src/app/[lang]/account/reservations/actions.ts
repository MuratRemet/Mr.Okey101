"use server";

import { refresh } from "next/cache";
import { getCurrentUser } from "@/server/auth/session";
import { cancelMyReservation } from "@/server/reservations/service";
import type { FormState } from "@/app/[lang]/business/actions";

export async function cancelMyReservationAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) return { status: "error", error: "notLoggedIn" };
  const ok = await cancelMyReservation(user.id, String(fd.get("id") ?? ""));
  if (!ok) return { status: "error", error: "cannotCancel" };
  refresh();
  return { status: "ok", message: "saved" };
}
