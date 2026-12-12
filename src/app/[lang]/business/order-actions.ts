"use server";

import { refresh } from "next/cache";
import { publishBusiness } from "@/server/realtime/bus";
import { redirect } from "next/navigation";
import { defaultLocale, hasLocale } from "@/i18n/config";
import { isDatabaseConfigured } from "@/server/db";
import { getCurrentUser } from "@/server/auth/session";
import { AccessDenied, InvalidInput } from "@/server/business/service";
import { archiveCategory, archiveItem, createCategory, saveItem, setItemAvailable, setOrderStatus, setOrdersEnabled, settleTable } from "@/server/orders/service";
import type { FormState } from "./actions";

// Menukaart beheren, bestellingen bijwerken en afrekenen. Rechten worden in src/server/orders/service.ts gecontroleerd.

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "");
const loc = (lang: string) => (hasLocale(lang) ? lang : defaultLocale);

async function requireUser(lang: string) {
  if (!isDatabaseConfigured()) throw new InvalidInput("unavailable");
  const user = await getCurrentUser();
  if (!user) redirect(`/${loc(lang)}/account/login`);
  return user;
}
function toState(e: unknown): FormState {
  if (e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")) throw e;
  if (e instanceof AccessDenied) return { status: "error", error: "accessDenied" };
  if (e instanceof InvalidInput) return { status: "error", error: e.code };
  console.error("[orders]", e);
  return { status: "error", error: "unknown" };
}

export async function menuAction(lang: string, businessId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  try {
    const user = await requireUser(lang);
    const op = str(fd, "op");
    const id = str(fd, "id");
    if (op === "addCategory") await createCategory(user.id, businessId, str(fd, "name"));
    else if (op === "archiveCategory") await archiveCategory(user.id, businessId, id);
    else if (op === "saveItem")
      await saveItem(user.id, businessId, { id: id || undefined, categoryId: str(fd, "categoryId"), name: str(fd, "name"), description: str(fd, "description"), price: str(fd, "price") });
    else if (op === "hide" || op === "show") await setItemAvailable(user.id, businessId, id, op === "show");
    else if (op === "archiveItem") await archiveItem(user.id, businessId, id);
    else if (op === "ordersOn" || op === "ordersOff") await setOrdersEnabled(user.id, businessId, op === "ordersOn");
    else return { status: "error", error: "unknown" };
    publishBusiness(businessId);
    refresh();
    return { status: "ok", message: "saved" };
  } catch (e) {
    return toState(e);
  }
}

export async function boardAction(lang: string, businessId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  try {
    const user = await requireUser(lang);
    const op = str(fd, "op");
    const id = str(fd, "id");
    if (op === "preparing" || op === "served" || op === "cancelled") await setOrderStatus(user.id, businessId, id, op);
    else if (op === "settle") await settleTable(user.id, businessId, id);
    else return { status: "error", error: "unknown" };
    publishBusiness(businessId);
    refresh();
    return { status: "ok", message: "saved" };
  } catch (e) {
    return toState(e);
  }
}
