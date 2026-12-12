import path from "node:path";
import { drizzle } from "drizzle-orm/mysql2";
import { migrate } from "drizzle-orm/mysql2/migrator";
import mysql from "mysql2/promise";

/**
 * Voert openstaande databasemigraties uit (map drizzle/). Wordt bij het starten van de server aangeroepen
 * vanuit src/instrumentation.ts, hoe Hostinger de app ook start.
 * Lukt het niet, dan start de site toch; /api/health toont dan "migrations": 0 of "database": "error".
 */
export async function runMigrations(): Promise<void> {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.log("[migrate] Geen DATABASE_URL ingesteld: migraties overgeslagen.");
    return;
  }
  let connection: mysql.Connection | undefined;
  try {
    connection = await mysql.createConnection({ uri: url, multipleStatements: true, connectTimeout: 5000 });
    await migrate(drizzle(connection), { migrationsFolder: path.join(process.cwd(), "drizzle") });
    console.log("[migrate] Database is bijgewerkt.");
  } catch (error) {
    console.error("[migrate] Migratie mislukt:", error instanceof Error ? error.message : error);
  } finally {
    await connection?.end().catch(() => {});
  }
}
