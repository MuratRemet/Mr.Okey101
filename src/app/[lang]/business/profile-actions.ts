"use server";

import { refresh } from "next/cache";
import { publishBusiness } from "@/server/realtime/bus";
import { redirect } from "next/navigation";
import { defaultLocale, hasLocale } from "@/i18n/config";
import { getCurrentUser } from "@/server/auth/session";
import { AccessDenied } from "@/server/business/service";
import { saveProfile } from "@/server/venues/service";
import type { FormState } from "./actions";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "");

export async function profileAction(lang: string, businessId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  try {
    const user = await getCurrentUser();
    if (!user) redirect(`/${hasLocale(lang) ? lang : defaultLocale}/account/login`);
    await saveProfile(user.id, businessId, {
      listed: fd.get("listed") === "on",
      showMenu: fd.get("showMenu") === "on",
      description: str(fd, "description"),
      address: str(fd, "address"),
      postalCode: str(fd, "postalCode"),
      city: str(fd, "city"),
      phone: str(fd, "phone"),
      website: str(fd, "website"),
      instagram: str(fd, "instagram"),
      hours: Array.from({ length: 7 }, (_, d) => (fd.get(`open${d}`) === "on" ? { open: str(fd, `from${d}`), close: str(fd, `to${d}`) } : null)),
    });
  } catch (e) {
    if (e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")) throw e;
    if (e instanceof AccessDenied) return { status: "error", error: "accessDenied" };
    console.error("[profile]", e);
    return { status: "error", error: "unknown" };
  }
  publishBusiness(businessId);
    refresh();
  return { status: "ok", message: "saved" };
}
