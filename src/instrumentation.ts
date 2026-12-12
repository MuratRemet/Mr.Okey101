// Wordt door Next.js één keer uitgevoerd als de server start (niet tijdens de build).
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.NEXT_PHASE === "phase-production-build") return;
  const { runMigrations } = await import("./server/db/migrate");
  await runMigrations();
}
