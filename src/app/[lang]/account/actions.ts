"use server";

import { redirect } from "next/navigation";
import { hasLocale, defaultLocale, type Locale } from "@/i18n/config";
import { isDatabaseConfigured } from "@/server/db";
import { rateLimit } from "@/server/auth/rate-limit";
import { normalizeEmail } from "@/server/auth/validation";
import { clientIp, endSession, getCurrentUser, startSession } from "@/server/auth/session";
import {
  AccountBlocked,
  authenticate,
  registerUser,
  requestPasswordReset,
  resetPassword,
  sendVerificationMail,
  verifyEmail,
} from "@/server/auth/service";

// Server Actions voor accounts. Elke actie controleert zelf alles; vertrouw nooit op de browser.

export type AuthState =
  | { status: "idle" }
  | { status: "error"; error: string; values?: Record<string, string> }
  | { status: "done" };

const MIN = 60_000;
const str = (fd: FormData, k: string) => String(fd.get(k) ?? "");
const loc = (lang: string): Locale => (hasLocale(lang) ? lang : defaultLocale);

/** Terug naar de pagina waar je vandaan kwam (bijv. een uitnodiging). Alleen eigen paden, nooit een andere site. */
function nextPath(lang: string, fd: FormData, fallback: string): string {
  const n = str(fd, "next");
  return /^\/(nl|tr|en|de)\/[A-Za-z0-9/_-]{0,200}$/.test(n) && !n.includes("//") ? n : `/${loc(lang)}${fallback}`;
}

function guard(): AuthState | null {
  return isDatabaseConfigured() ? null : { status: "error", error: "unavailable" };
}

export async function registerAction(lang: string, _prev: AuthState, fd: FormData): Promise<AuthState> {
  const blocked = guard();
  if (blocked) return blocked;
  const values = { name: str(fd, "name"), email: str(fd, "email") };
  if (!rateLimit(`register:${await clientIp()}`, 5, 60 * MIN)) return { status: "error", error: "rateLimited", values };
  try {
    const result = await registerUser({ email: values.email, password: str(fd, "password"), name: values.name, locale: loc(lang) });
    if (!result.ok) return { status: "error", error: result.error, values };
    await startSession(result.userId);
  } catch (e) {
    console.error("[auth] register", e);
    return { status: "error", error: "unknown", values };
  }
  redirect(nextPath(lang, fd, "/account?welcome=1"));
}

export async function loginAction(lang: string, _prev: AuthState, fd: FormData): Promise<AuthState> {
  const blocked = guard();
  if (blocked) return blocked;
  const email = normalizeEmail(str(fd, "email"));
  const ip = await clientIp();
  if (!rateLimit(`login:ip:${ip}`, 30, 15 * MIN) || !rateLimit(`login:email:${email}`, 10, 15 * MIN)) {
    return { status: "error", error: "rateLimited", values: { email } };
  }
  let twofa = false;
  try {
    const user = await authenticate(email, str(fd, "password"));
    if (!user) return { status: "error", error: "loginFailed", values: { email } };
    await startSession(user.id);
    twofa = user.twofaEnabled;
  } catch (e) {
    if (e instanceof AccountBlocked) return { status: "error", error: "blocked", values: { email } };
    console.error("[auth] login", e);
    return { status: "error", error: "unknown", values: { email } };
  }
  const dest = nextPath(lang, fd, "/account");
  // Tweestapsverificatie aan: eerst de code, dan pas verder.
  redirect(twofa ? `/${loc(lang)}/account/2fa?next=${encodeURIComponent(dest)}` : dest);
}

export async function logoutAction(lang: string): Promise<void> {
  await endSession();
  redirect(`/${loc(lang)}`);
}

export async function forgotAction(lang: string, _prev: AuthState, fd: FormData): Promise<AuthState> {
  const blocked = guard();
  if (blocked) return blocked;
  const email = normalizeEmail(str(fd, "email"));
  if (!rateLimit(`forgot:ip:${await clientIp()}`, 10, 60 * MIN) || !rateLimit(`forgot:email:${email}`, 3, 60 * MIN)) {
    return { status: "error", error: "rateLimited", values: { email } };
  }
  try {
    await requestPasswordReset(email, loc(lang));
  } catch (e) {
    console.error("[auth] forgot", e);
  }
  // Altijd hetzelfde antwoord, zodat niemand kan uitzoeken welke adressen een account hebben.
  return { status: "done" };
}

export async function resetAction(lang: string, _prev: AuthState, fd: FormData): Promise<AuthState> {
  const blocked = guard();
  if (blocked) return blocked;
  if (!rateLimit(`reset:${await clientIp()}`, 10, 15 * MIN)) return { status: "error", error: "rateLimited" };
  const result = await resetPassword(str(fd, "token"), str(fd, "password")).catch((e) => {
    console.error("[auth] reset", e);
    return { ok: false as const, error: "unknown" as const };
  });
  if (!result.ok) return { status: "error", error: result.error };
  redirect(`/${loc(lang)}/account/login?reset=1`);
}

export async function verifyAction(lang: string, _prev: AuthState, fd: FormData): Promise<AuthState> {
  const blocked = guard();
  if (blocked) return blocked;
  if (!rateLimit(`verify:${await clientIp()}`, 20, 15 * MIN)) return { status: "error", error: "rateLimited" };
  const ok = await verifyEmail(str(fd, "token")).catch(() => false);
  if (!ok) return { status: "error", error: "tokenInvalid" };
  redirect(`/${loc(lang)}/account?verified=1`);
}

export async function resendVerificationAction(lang: string, prev: AuthState): Promise<AuthState> {
  void prev;
  const user = await getCurrentUser();
  if (!user) redirect(`/${loc(lang)}/account/login`);
  if (user.emailVerified) return { status: "done" };
  if (!rateLimit(`resend:${user.id}`, 3, 60 * MIN)) return { status: "error", error: "rateLimited" };
  await sendVerificationMail(user, loc(lang));
  return { status: "done" };
}
