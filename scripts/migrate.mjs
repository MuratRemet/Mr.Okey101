// Handmatig migraties uitvoeren: `npm run db:migrate` (met DATABASE_URL ingesteld).
// Normaal gebeurt dit automatisch bij het starten van de server (src/instrumentation.ts).
import path from "node:path";
import { drizzle } from "drizzle-orm/mysql2";
import { migrate } from "drizzle-orm/mysql2/migrator";
import mysql from "mysql2/promise";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("[migrate] Stel eerst DATABASE_URL in.");
  process.exit(1);
}
const connection = await mysql.createConnection({ uri: url, multipleStatements: true });
try {
  await migrate(drizzle(connection), { migrationsFolder: path.join(process.cwd(), "drizzle") });
  console.log("[migrate] Database is bijgewerkt.");
} finally {
  await connection.end();
}
