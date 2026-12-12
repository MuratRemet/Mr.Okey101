import { connection } from "next/server";
import { sql } from "drizzle-orm";
import { getDb, isDatabaseConfigured } from "@/server/db";

// Controlepunt voor Murat en Hostinger: /api/health laat zien of de site en de database werken.
// Geeft bewust geen foutdetails of gegevens prijs.
export async function GET() {
  await connection(); // altijd per verzoek controleren, nooit vooraf vastleggen
  let database: "connected" | "not_configured" | "error" = "not_configured";
  let migrations: number | null = null;
  if (isDatabaseConfigured()) {
    try {
      await getDb().execute(sql`SELECT 1`);
      database = "connected";
      try {
        const [rows] = (await getDb().execute(sql`SELECT COUNT(*) AS n FROM __drizzle_migrations`)) as unknown as [{ n: number }[]];
        migrations = Number(rows[0]?.n ?? 0);
      } catch {
        migrations = 0; // tabellen bestaan nog niet: migraties zijn niet uitgevoerd
      }
    } catch {
      database = "error";
    }
  }
  return Response.json(
    { ok: database !== "error", app: "oqtime", version: process.env.npm_package_version ?? null, database, migrations },
    { status: database === "error" ? 503 : 200, headers: { "Cache-Control": "no-store" } },
  );
}
