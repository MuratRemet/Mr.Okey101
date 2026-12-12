import "server-only";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import * as schema from "./schema";

// Eén gedeelde verbindingspool per serverproces (ook bij herladen in ontwikkeling).
const globalForDb = globalThis as unknown as { oqtimePool?: mysql.Pool };

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

function getPool(): mysql.Pool {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is niet ingesteld.");
  globalForDb.oqtimePool ??= mysql.createPool({ uri: url, connectionLimit: 5, timezone: "Z" });
  return globalForDb.oqtimePool;
}

/** Databaseverbinding voor server-code. Gebruik nooit in client-componenten. */
export function getDb() {
  return drizzle(getPool(), { schema, mode: "default" });
}

export { schema };
