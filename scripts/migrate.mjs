// Voert openstaande databasemigraties uit (map drizzle/) bij het starten van de app.
// Zonder DATABASE_URL wordt deze stap overgeslagen, zodat de site ook zonder database blijft werken.
import { drizzle } from "drizzle-orm/mysql2";
import { migrate } from "drizzle-orm/mysql2/migrator";
import mysql from "mysql2/promise";

const url = process.env.DATABASE_URL;
if (!url) {
  console.log("[migrate] Geen DATABASE_URL ingesteld: migraties overgeslagen.");
  process.exit(0);
}

let connection;
try {
  connection = await mysql.createConnection({ uri: url, multipleStatements: true });
  await migrate(drizzle(connection), { migrationsFolder: new URL("../drizzle", import.meta.url).pathname });
  console.log("[migrate] Database is bijgewerkt.");
} catch (error) {
  // De site start toch, zodat een verkeerde instelling niet de hele site platlegt. /api/health toont dan "error".
  console.error("[migrate] Migratie mislukt:", error instanceof Error ? error.message : error);
} finally {
  await connection?.end();
}
