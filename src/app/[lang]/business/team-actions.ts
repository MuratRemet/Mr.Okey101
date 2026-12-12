"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { defaultLocale, hasLocale, type Locale } from "@/i18n/config";
import { isDatabaseConfigured } from "@/server/db";
import { getCurrentUser } from "@/server/auth/session";
import { rateLimit } from "@/server/auth/rate-limit";
import { AccessDenied, InvalidInput } from "@/server/business/service";
import { acceptInvite, changeMemberRole, inviteMember, removeMember, revokeInvite } from "@/server/business/team";
import type { FormState } from "./actions";

// Server Actions voor het team van een zaak. Rechten worden in src/server/business/team.ts gecontroleerd.

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "");
const loc = (lang: string): Locale => (hasLocale(lang) ? lang : defaultLocale);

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
  console.error("[team]", e);
  return { status: "error", error: "unknown" };
}

export async function inviteAction(lang: string, businessId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  try {
    const user = await requireUser(lang);
    if (!rateLimit(`invite:${user.id}`, 20, 24 * 3600_000)) return { status: "error", error: "tooManyInvites" };
    const { mailSent } = await inviteMember(user.id, businessId, str(fd, "email"), str(fd, "role"), loc(str(fd, "locale") || lang));
    refresh();
    return { status: "ok", message: mailSent ? "invited" : "invitedNoMail" };
  } catch (e) {
    return toState(e);
  }
}

export async function teamItemAction(lang: string, businessId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  try {
    const user = await requireUser(lang);
    const id = str(fd, "id");
    const op = str(fd, "op");
    if (op === "revoke") await revokeInvite(user.id, businessId, id);
    else if (op === "remove") await removeMember(user.id, businessId, id);
    else if (op === "makeManager") await changeMemberRole(user.id, businessId, id, "manager");
    else if (op === "makeService") await changeMemberRole(user.id, businessId, id, "service");
    else return { status: "error", error: "unknown" };
    refresh();
    return { status: "ok", message: "saved" };
  } catch (e) {
    return toState(e);
  }
}

/** De genodigde accepteert. Niet ingelogd → eerst inloggen, daarna terug naar de uitnodiging. */
export async function acceptInviteAction(lang: string, token: string): Promise<void> {
  const l = loc(lang);
  const back = `/${l}/invite/${encodeURIComponent(token)}`;
  if (!isDatabaseConfigured()) redirect(`${back}?error=unavailable`);
  const user = await getCurrentUser();
  if (!user) redirect(`/${l}/account/login?next=${encodeURIComponent(back)}`);
  let businessId: string;
  try {
    businessId = await acceptInvite(token, user);
  } catch (e) {
    const code = e instanceof InvalidInput ? e.code : "unknown";
    if (!(e instanceof InvalidInput)) console.error("[team] accept", e);
    redirect(`${back}?error=${code}`);
  }
  redirect(`/${l}/business/${businessId}?joined=1`);
}
