import { NextResponse } from "next/server";
import { getCurrentUser, clientIp } from "@/server/auth/session";
import { rateLimit } from "@/server/auth/rate-limit";
import { exportMyData } from "@/server/auth/account-data";

// AVG: download van je eigen gegevens als JSON-bestand. Alleen voor de ingelogde gebruiker zelf.
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "notLoggedIn" }, { status: 401 });
  if (!rateLimit(`export:${user.id}`, 5, 3600_000) || !rateLimit(`export:ip:${await clientIp()}`, 20, 3600_000)) return NextResponse.json({ error: "rateLimited" }, { status: 429 });
  const data = await exportMyData(user.id);
  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="oqtime-mijn-gegevens-${new Date().toISOString().slice(0, 10)}.json"`,
      "cache-control": "no-store",
    },
  });
}
