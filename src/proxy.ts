import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { defaultLocale, locales, type Locale } from "@/i18n/config";

// Kiest de taal op basis van de browserinstelling (Accept-Language).
function getLocale(request: NextRequest): Locale {
  const header = request.headers.get("accept-language") ?? "";
  const preferred = header
    .split(",")
    .map((part) => part.split(";")[0].trim().slice(0, 2).toLowerCase());
  return (preferred.find((code) => (locales as readonly string[]).includes(code)) as Locale) ?? defaultLocale;
}

// Stuurt bezoekers zonder taal in de URL door, bijv. "/" → "/nl".
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const hasLocale = locales.some(
    (locale) => pathname === `/${locale}` || pathname.startsWith(`/${locale}/`),
  );
  if (hasLocale) return;

  request.nextUrl.pathname = `/${getLocale(request)}${pathname === "/" ? "" : pathname}`;
  return NextResponse.redirect(request.nextUrl);
}

export const config = {
  // Sla interne Next.js-paden en bestanden met een extensie over (iconen, manifest, prototype).
  matcher: ["/((?!_next|api|.*\\..*).*)"],
};
