"use server";

import { refresh } from "next/cache";
import { publishBusiness } from "@/server/realtime/bus";
import { redirect } from "next/navigation";
import { defaultLocale, hasLocale } from "@/i18n/config";
import { isDatabaseConfigured } from "@/server/db";
import { getCurrentUser } from "@/server/auth/session";
import { rateLimit } from "@/server/auth/rate-limit";
import { parseTableLabels } from "@/server/business/labels";
import {
  AccessDenied,
  InvalidInput,
  archiveLocation,
  archiveTable,
  createBusiness,
  createLocation,
  createTables,
  replaceQrCode,
  setTableBlocked,
  updateBusinessSettings,
} from "@/server/business/service";
import { TableError, releaseTable } from "@/server/table/service";

// Server Actions voor het Business Dashboard. Elke actie controleert inloggen en rechten opnieuw op de server.

export type FormState =
  | { status: "idle" }
  | { status: "error"; error: string }
  | { status: "ok"; message: string; vars?: Record<string, number> };

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "");
const loc = (lang: string) => (hasLocale(lang) ? lang : defaultLocale);

async function requireUser(lang: string) {
  if (!isDatabaseConfigured()) throw new InvalidInput("unavailable");
  const user = await getCurrentUser();
  if (!user) redirect(`/${loc(lang)}/account/login`);
  return user;
}

function toState(e: unknown): FormState {
  if (e instanceof AccessDenied) return { status: "error", error: "accessDenied" };
  if (e instanceof InvalidInput) return { status: "error", error: e.code };
  if (e instanceof TableError) return { status: "error", error: e.code };
  // redirect() werkt met een speciale fout; die moet doorgegeven worden.
  if (e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")) throw e;
  console.error("[business]", e);
  return { status: "error", error: "unknown" };
}

const COUNTRIES: Record<string, { currency: string; timezone: string }> = {
  NL: { currency: "EUR", timezone: "Europe/Amsterdam" },
  BE: { currency: "EUR", timezone: "Europe/Brussels" },
  DE: { currency: "EUR", timezone: "Europe/Berlin" },
  TR: { currency: "TRY", timezone: "Europe/Istanbul" },
};

export async function createBusinessAction(lang: string, _prev: FormState, fd: FormData): Promise<FormState> {
  let id: string;
  try {
    const user = await requireUser(lang);
    if (!user.emailVerified) return { status: "error", error: "verifyFirst" };
    if (!rateLimit(`business:create:${user.id}`, 5, 24 * 3600_000)) return { status: "error", error: "unknown" };
    const country = COUNTRIES[str(fd, "country")] ? str(fd, "country") : "NL";
    id = await createBusiness(user.id, {
      name: str(fd, "name"),
      locationName: str(fd, "locationName"),
      city: str(fd, "city"),
      country,
      currency: COUNTRIES[country].currency,
      timezone: COUNTRIES[country].timezone,
      locale: loc(lang),
    });
  } catch (e) {
    return toState(e);
  }
  redirect(`/${loc(lang)}/business/${id}`);
}

export async function createLocationAction(lang: string, businessId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  try {
    const user = await requireUser(lang);
    await createLocation(user.id, businessId, { name: str(fd, "name"), city: str(fd, "city") });
    publishBusiness(businessId);
    refresh();
    return { status: "ok", message: "saved" };
  } catch (e) {
    return toState(e);
  }
}

export async function createTablesAction(lang: string, businessId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  try {
    const user = await requireUser(lang);
    const labels = parseTableLabels(str(fd, "labels"));
    if (!labels) return { status: "error", error: "labelsInvalid" };
    const { created, skipped } = await createTables(user.id, businessId, str(fd, "locationId"), labels);
    publishBusiness(businessId);
    refresh();
    return { status: "ok", message: skipped ? "createdSkipped" : "created", vars: { n: created, s: skipped } };
  } catch (e) {
    return toState(e);
  }
}

/** Knoppen bij een tafel of vestiging: blokkeren, vrijgeven, verwijderen, nieuwe QR-code. */
export async function itemAction(lang: string, businessId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  try {
    const user = await requireUser(lang);
    const id = str(fd, "id");
    switch (str(fd, "op")) {
      case "block":
        await setTableBlocked(user.id, businessId, id, true);
        break;
      case "unblock":
        await setTableBlocked(user.id, businessId, id, false);
        break;
      case "archiveTable":
        await archiveTable(user.id, businessId, id);
        break;
      case "replaceQr":
        await replaceQrCode(user.id, businessId, id);
        break;
      case "release":
        await releaseTable(user.id, businessId, id, str(fd, "reason"));
        break;
      case "archiveLocation":
        await archiveLocation(user.id, businessId, id);
        break;
      default:
        return { status: "error", error: "unknown" };
    }
    publishBusiness(businessId);
    refresh();
    return { status: "ok", message: "saved" };
  } catch (e) {
    return toState(e);
  }
}

export async function updateSettingsAction(lang: string, businessId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  try {
    const user = await requireUser(lang);
    let rules: unknown = null;
    try {
      rules = JSON.parse(str(fd, "rules101"));
    } catch {
      rules = null;
    }
    await updateBusinessSettings(user.id, businessId, {
      name: str(fd, "name"),
      takeoverInactivityMinutes: str(fd, "takeoverInactivityMinutes"),
      takeoverResponseMinutes: str(fd, "takeoverResponseMinutes"),
      waitingSessionExpiryMinutes: str(fd, "waitingSessionExpiryMinutes"),
      scoreConfirmationRequired: fd.get("scoreConfirmationRequired") === "on",
      calculatorEnabled: fd.get("calculatorEnabled") === "on",
      cameraEnabled: fd.get("cameraEnabled") === "on",
      rules101: rules,
    });
    publishBusiness(businessId);
    refresh();
    return { status: "ok", message: "saved" };
  } catch (e) {
    return toState(e);
  }
}
