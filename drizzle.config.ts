import { defineConfig } from "drizzle-kit";

// Alleen nodig voor ontwikkelaars: `npm run db:generate` maakt een nieuwe migratie in drizzle/.
export default defineConfig({
  dialect: "mysql",
  schema: "./src/server/db/schema.ts",
  out: "./drizzle",
  dbCredentials: { url: process.env.DATABASE_URL ?? "mysql://oqtime:oqtime_dev@localhost:3306/oqtime" },
  strict: true,
  verbose: true,
});
