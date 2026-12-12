"use server";

import { refresh } from "next/cache";
import { publishBusiness } from "@/server/realtime/bus";
import { redirect } from "next/navigation";
import { defaultLocale, hasLocale } from "@/i18n/config";
import { isDatabaseConfigured } from "@/server/db";
import { getCurrentUser } from "@/server/auth/session";
import { AccessDenied, InvalidInput } from "@/server/business/service";
import { createStaffReservation, moveReservation, saveReservationSettings, setReservationStatus } from "@/server/reservations/service";
import type { FormState } from "./actions";

// Reserveringen beheren door de zaak. Rechten worden in src/server/reservations/service.ts gecontroleerd.

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "");
const loc = (lang: string) => (hasLocale(lang) ? lang : defaultLocale);

function toState(e: unknown): FormState {
  if (e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")) throw e;
  if (e instanceof AccessDenied) return { status: "error", error: "accessDenied" };
  if (e instanceof InvalidInput) return { status: "error", error: e.code };
  console.error("[reservations]", e);
  return { status: "error", error: "unknown" };
}

export async function reservationAction(lang: string, businessId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  try {
    if (!isDatabaseConfigured()) throw new InvalidInput("unavailable");
    const user = await getCurrentUser();
    if (!user) redirect(`/${loc(lang)}/account/login`);
    const op = str(fd, "op");
    if (op === "create") {
      await createStaffReservation(user.id, businessId, {
        date: str(fd, "date"),
        time: str(fd, "time"),
        party: Number(str(fd, "party")),
        name: str(fd, "name"),
        phone: str(fd, "phone"),
        note: str(fd, "note"),
        tableId: str(fd, "tableId"),
      });
      publishBusiness(businessId);
    refresh();
      return { status: "ok", message: "resCreated" };
    }
    if (op === "move") await moveReservation(user.id, businessId, str(fd, "id"), str(fd, "tableId"));
    else if (op === "settings") {
      const hours = Array.from({ length: 7 }, (_, d) => (fd.get(`open${d}`) === "on" ? { open: str(fd, `from${d}`), close: str(fd, `to${d}`) } : null));
      await saveReservationSettings(user.id, businessId, {
        enabled: fd.get("enabled") === "on",
        autoConfirm: fd.get("autoConfirm") === "on",
        durationMinutes: Number(str(fd, "durationMinutes")),
        slotMinutes: Number(str(fd, "slotMinutes")),
        minNoticeMinutes: Number(str(fd, "minNoticeMinutes")),
        maxDaysAhead: Number(str(fd, "maxDaysAhead")),
        maxPartySize: Number(str(fd, "maxPartySize")),
        holdMinutes: Number(str(fd, "holdMinutes")),
        hours,
      });
    } else await setReservationStatus(user.id, businessId, str(fd, "id"), op);
    publishBusiness(businessId);
    refresh();
    return { status: "ok", message: "saved" };
  } catch (e) {
    return toState(e);
  }
}
