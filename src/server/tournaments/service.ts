import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/server/db";
import type { TournamentSettings } from "@/server/db/schema";
import type { PublicUser } from "@/server/auth/service";
import { appUrl } from "@/server/auth/service";
import { AccessDenied, InvalidInput, requirePermission } from "@/server/business/service";
import { cleanText } from "@/server/business/labels";
import { isDate, localToUtc, utcToLocal } from "@/server/reservations/slots";
import { awardForTournament } from "@/server/loyalty/service";
import { nextSlot, planKnockout, planLeague, shuffle, standings, winnerFromScores, type Standing } from "./engine";

// Toernooien per zaak: aanmaken, inschrijven (online of door de zaak), schema maken, uitslagen, stand.
// OQTime regelt geen inleg of prijzengeld; dat staat hooguit als tekst in 'info'.

const { tournaments, tournamentEntries: entries, tournamentMatches: matches, businesses, auditLogs } = schema;
type T = typeof tournaments.$inferSelect;

export const TOURNAMENT_DEFAULTS: TournamentSettings = { pointsWin: 3, pointsDraw: 1, pointsLoss: 0, lowestWins: true, selfRegister: true };
const settingsOf = (t: T): TournamentSettings => ({ ...TOURNAMENT_DEFAULTS, ...(t.settings ?? {}) });
const clamp = (v: unknown, min: number, max: number, d: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : d;
};

async function audit(businessId: string, actor: string, action: string, id: string, data?: Record<string, unknown>) {
  await getDb().insert(auditLogs).values({ id: randomUUID(), businessId, actorUserId: actor, action, entityType: "tournament", entityId: id, data: data ?? null });
}

async function load(id: string): Promise<T> {
  const [t] = await getDb().select().from(tournaments).where(eq(tournaments.id, id)).limit(1);
  if (!t) throw new InvalidInput("notFound");
  return t;
}
async function loadForStaff(userId: string, id: string) {
  const t = await load(id);
  await requirePermission(userId, t.businessId, "tournaments.manage");
  return t;
}

// ── Lezen ──────────────────────────────────────────────────────────────

export interface TournamentView {
  id: string;
  businessId: string;
  businessName: string;
  name: string;
  format: "knockout" | "league";
  teamSize: number;
  status: T["status"];
  startsAt: { date: string; time: string } | null;
  maxEntries: number;
  info: string | null;
  settings: TournamentSettings;
  entries: { id: string; name: string; players: string[]; mine: boolean }[];
  rounds: { round: number; matches: MatchView[] }[];
  standings: (Standing & { name: string })[] | null;
  champion: string | null;
  publicUrl: string;
  myEntryId: string | null;
}
export interface MatchView {
  id: string;
  round: number;
  position: number;
  a: { id: string; name: string } | null;
  b: { id: string; name: string } | null;
  scoreA: number | null;
  scoreB: number | null;
  winner: string | null;
  status: "pending" | "done" | "bye";
  table: string | null;
  /** Kan nu uitgevoerd worden: beide kanten bekend en nog niet gespeeld (of te corrigeren). */
  playable: boolean;
}

async function view(t: T, viewerId: string | null): Promise<TournamentView> {
  const db = getDb();
  const [b] = await db.select({ name: businesses.name, tz: businesses.timezone }).from(businesses).where(eq(businesses.id, t.businessId)).limit(1);
  const es = await db.select().from(entries).where(and(eq(entries.tournamentId, t.id), eq(entries.status, "active"))).orderBy(asc(entries.createdAt));
  const ms = await db.select().from(matches).where(eq(matches.tournamentId, t.id)).orderBy(asc(matches.round), asc(matches.position));
  const name = new Map(es.map((e) => [e.id, e.name]));
  const side = (id: string | null) => (id ? { id, name: name.get(id) ?? "?" } : null);
  const s = settingsOf(t);
  const nextDone = (m: (typeof ms)[number]) => {
    if (t.format !== "knockout") return false;
    const n = nextSlot(m.round, m.position);
    return ms.some((x) => x.round === n.round && x.position === n.position && x.status === "done");
  };
  const mv: MatchView[] = ms.map((m) => ({
    id: m.id,
    round: m.round,
    position: m.position,
    a: side(m.entryA),
    b: side(m.entryB),
    scoreA: m.scoreA,
    scoreB: m.scoreB,
    winner: m.winner,
    status: m.status,
    table: m.tableLabel,
    playable: t.status === "running" && !!m.entryA && !!m.entryB && m.status !== "bye" && !nextDone(m),
  }));
  const roundNums = [...new Set(mv.map((m) => m.round))];
  let champion: string | null = null;
  if (t.format === "knockout" && ms.length) {
    const final = ms.filter((m) => m.round === Math.max(...roundNums))[0];
    if (final?.winner) champion = name.get(final.winner) ?? null;
  }
  const st =
    t.format === "league"
      ? standings(
          es.map((e) => e.id),
          ms.map((m) => ({ a: m.entryA, b: m.entryB, scoreA: m.scoreA, scoreB: m.scoreB, winner: m.winner, done: m.status === "done" })),
          { win: s.pointsWin, draw: s.pointsDraw, loss: s.pointsLoss, lowestWins: s.lowestWins },
        ).map((x) => ({ ...x, name: name.get(x.entryId) ?? "?" }))
      : null;
  if (t.format === "league" && t.status === "finished" && st?.length) champion = st[0].name;
  const mine = viewerId ? es.find((e) => e.userId === viewerId)?.id ?? null : null;
  return {
    id: t.id,
    businessId: t.businessId,
    businessName: b?.name ?? "",
    name: t.name,
    format: t.format,
    teamSize: t.teamSize,
    status: t.status,
    startsAt: t.startsAt ? utcToLocal(t.startsAt, b?.tz ?? "Europe/Amsterdam") : null,
    maxEntries: t.maxEntries,
    info: t.info,
    settings: s,
    entries: es.map((e) => ({ id: e.id, name: e.name, players: e.players, mine: !!viewerId && e.userId === viewerId })),
    rounds: roundNums.map((r) => ({ round: r, matches: mv.filter((m) => m.round === r) })),
    standings: st,
    champion,
    publicUrl: `${appUrl()}/tournament/${t.id}`,
    myEntryId: mine,
  };
}

export async function getTournamentForStaff(userId: string, id: string) {
  return view(await loadForStaff(userId, id), userId);
}

/** Openbaar (ook zonder account). Concepten zijn alleen voor de zaak zichtbaar. */
export async function getTournamentPublic(id: string, viewer: PublicUser | null) {
  let t: T;
  try {
    t = await load(id);
  } catch {
    return null;
  }
  if (t.status === "draft") return null;
  return view(t, viewer?.id ?? null);
}

export async function listTournaments(userId: string, businessId: string) {
  await requirePermission(userId, businessId, "tournaments.manage");
  const rows = await getDb().select().from(tournaments).where(eq(tournaments.businessId, businessId)).orderBy(desc(tournaments.createdAt)).limit(100);
  const counts = rows.length
    ? await getDb().select({ t: entries.tournamentId, id: entries.id }).from(entries).where(and(inArray(entries.tournamentId, rows.map((r) => r.id)), eq(entries.status, "active")))
    : [];
  return rows.map((r) => ({ id: r.id, name: r.name, format: r.format, teamSize: r.teamSize, status: r.status, entries: counts.filter((c) => c.t === r.id).length, maxEntries: r.maxEntries }));
}

/** Lopende en open toernooien van een zaak, voor gasten (bijv. op de boekingspagina). */
export async function listPublicTournaments(businessId: string) {
  return getDb()
    .select({ id: tournaments.id, name: tournaments.name, status: tournaments.status })
    .from(tournaments)
    .where(and(eq(tournaments.businessId, businessId), inArray(tournaments.status, ["open", "running"])))
    .orderBy(desc(tournaments.createdAt))
    .limit(10);
}

// ── Beheer ─────────────────────────────────────────────────────────────

export interface TournamentInput {
  name: string;
  format: string;
  teamSize: number;
  date: string;
  time: string;
  maxEntries: number;
  info: string;
  selfRegister: boolean;
  lowestWins: boolean;
  pointsWin: number;
  pointsDraw: number;
  pointsLoss: number;
}

async function tzOf(businessId: string) {
  const [b] = await getDb().select({ tz: businesses.timezone }).from(businesses).where(eq(businesses.id, businessId)).limit(1);
  return b?.tz ?? "Europe/Amsterdam";
}

function clean(input: TournamentInput, tz: string) {
  const name = cleanText(input.name, 80);
  if (!name) throw new InvalidInput("nameRequired");
  const startsAt = isDate(input.date) && /^([01]\d|2[0-3]):[0-5]\d$/.test(input.time) ? localToUtc(input.date, input.time, tz) : null;
  return {
    name,
    startsAt,
    maxEntries: clamp(input.maxEntries, 2, 128, 16),
    info: cleanText(input.info, 500) || null,
    settings: {
      selfRegister: input.selfRegister,
      lowestWins: input.lowestWins,
      pointsWin: clamp(input.pointsWin, 0, 10, 3),
      pointsDraw: clamp(input.pointsDraw, 0, 10, 1),
      pointsLoss: clamp(input.pointsLoss, 0, 10, 0),
    } satisfies TournamentSettings,
  };
}

export async function createTournament(userId: string, businessId: string, input: TournamentInput) {
  await requirePermission(userId, businessId, "tournaments.manage");
  const c = clean(input, await tzOf(businessId));
  const id = randomUUID();
  await getDb().insert(tournaments).values({
    id,
    businessId,
    format: input.format === "league" ? "league" : "knockout",
    teamSize: Number(input.teamSize) === 1 ? 1 : 2,
    status: "draft",
    createdBy: userId,
    ...c,
  });
  await audit(businessId, userId, "tournament.create", id, { name: c.name });
  return id;
}

export async function updateTournament(userId: string, id: string, input: TournamentInput) {
  const t = await loadForStaff(userId, id);
  if (t.status === "running" || t.status === "finished") throw new InvalidInput("alreadyStarted");
  const c = clean(input, await tzOf(t.businessId));
  await getDb()
    .update(tournaments)
    .set({ ...c, format: input.format === "league" ? "league" : "knockout", teamSize: Number(input.teamSize) === 1 ? 1 : 2 })
    .where(eq(tournaments.id, id));
}

export async function setTournamentStatus(userId: string, id: string, op: "open" | "close" | "cancel" | "finish") {
  const t = await loadForStaff(userId, id);
  const to = { open: "open", close: "draft", cancel: "cancelled", finish: "finished" } as const;
  const allowed: Record<string, T["status"][]> = { open: ["draft"], close: ["open"], cancel: ["draft", "open", "running"], finish: ["running"] };
  if (!allowed[op]?.includes(t.status)) throw new InvalidInput("wrongStatus");
  await getDb().update(tournaments).set({ status: to[op] }).where(eq(tournaments.id, id));
  await audit(t.businessId, userId, `tournament.${op}`, id);
}

function cleanPlayers(names: string[], teamSize: number) {
  const players = names.map((n) => cleanText(n, 40)).filter(Boolean).slice(0, teamSize);
  if (players.length < 1) throw new InvalidInput("nameRequired");
  return players;
}

async function activeCount(tid: string) {
  return (await getDb().select({ id: entries.id }).from(entries).where(and(eq(entries.tournamentId, tid), eq(entries.status, "active")))).length;
}

export async function addEntry(userId: string, id: string, input: { name: string; players: string[] }) {
  const t = await loadForStaff(userId, id);
  if (t.status === "running" || t.status === "finished" || t.status === "cancelled") throw new InvalidInput("alreadyStarted");
  if ((await activeCount(id)) >= t.maxEntries) throw new InvalidInput("full");
  const players = cleanPlayers(input.players, t.teamSize);
  const name = cleanText(input.name, 60) || players.join(" & ");
  await getDb().insert(entries).values({ id: randomUUID(), tournamentId: id, name, players, userId: null });
}

export async function removeEntry(userId: string, id: string, entryId: string) {
  const t = await loadForStaff(userId, id);
  if (t.status === "running" || t.status === "finished") throw new InvalidInput("alreadyStarted");
  await getDb().delete(entries).where(and(eq(entries.id, entryId), eq(entries.tournamentId, id)));
}

/** Schema maken en starten. Bij knock-out schuiven deelnemers met een vrije plek direct door. */
export async function startTournament(userId: string, id: string, draw: boolean) {
  const t = await loadForStaff(userId, id);
  if (t.status !== "open" && t.status !== "draft") throw new InvalidInput("wrongStatus");
  const db = getDb();
  const es = await db.select().from(entries).where(and(eq(entries.tournamentId, id), eq(entries.status, "active"))).orderBy(asc(entries.createdAt));
  if (es.length < 2) throw new InvalidInput("tooFewEntries");
  const order = draw ? shuffle(es.map((e) => e.id), Date.now() % 2 ** 31) : es.map((e) => e.id);
  const plan = t.format === "league" ? planLeague(order) : planKnockout(order);
  await db.transaction(async (tx) => {
    await tx.select({ id: tournaments.id }).from(tournaments).where(eq(tournaments.id, id)).for("update");
    await tx.delete(matches).where(eq(matches.tournamentId, id));
    const rows = plan.map((m) => ({
      id: randomUUID(),
      tournamentId: id,
      round: m.round,
      position: m.position,
      entryA: m.a,
      entryB: m.b,
      status: m.bye ? ("bye" as const) : ("pending" as const),
      winner: m.bye ? (m.a ?? m.b) : null,
    }));
    // vrije plekken: winnaar direct in de volgende ronde zetten
    for (const r of rows.filter((x) => x.status === "bye" && x.winner)) {
      const n = nextSlot(r.round, r.position);
      const target = rows.find((x) => x.round === n.round && x.position === n.position);
      if (target) target[n.side === "a" ? "entryA" : "entryB"] = r.winner;
    }
    for (let i = 0; i < rows.length; i += 100) await tx.insert(matches).values(rows.slice(i, i + 100));
    await tx.update(tournaments).set({ status: "running" }).where(eq(tournaments.id, id));
  });
  await audit(t.businessId, userId, "tournament.start", id, { entries: es.length, draw });
  await awardForTournament(t.businessId, id);
}

/**
 * Uitslag invoeren of corrigeren. `winnerSide` is nodig bij gelijke scores in een knock-out.
 * Knock-out: de winnaar gaat door naar de volgende ronde (corrigeren kan zolang die nog niet gespeeld is).
 */
export async function recordResult(userId: string, id: string, matchId: string, input: { scoreA: string; scoreB: string; winnerSide: string; table: string }) {
  const t = await loadForStaff(userId, id);
  if (t.status !== "running") throw new InvalidInput("wrongStatus");
  const s = settingsOf(t);
  const num = (v: string) => (v.trim() === "" ? null : Number.isInteger(Number(v)) && Math.abs(Number(v)) <= 100000 ? Number(v) : NaN);
  const scoreA = num(input.scoreA), scoreB = num(input.scoreB);
  if (Number.isNaN(scoreA) || Number.isNaN(scoreB)) throw new InvalidInput("invalidScore");
  const db = getDb();
  let finished = false;
  await db.transaction(async (tx) => {
    await tx.select({ id: tournaments.id }).from(tournaments).where(eq(tournaments.id, id)).for("update");
    const all = await tx.select().from(matches).where(eq(matches.tournamentId, id));
    const m = all.find((x) => x.id === matchId);
    if (!m || !m.entryA || !m.entryB || m.status === "bye") throw new InvalidInput("notPlayable");
    let winner: string | null = null;
    if (input.winnerSide === "a") winner = m.entryA;
    else if (input.winnerSide === "b") winner = m.entryB;
    else if (scoreA !== null && scoreB !== null) {
      const w = winnerFromScores(scoreA, scoreB, s.lowestWins);
      winner = w === "a" ? m.entryA : w === "b" ? m.entryB : null;
    }
    if (t.format === "knockout" && !winner) throw new InvalidInput("winnerRequired");
    if (t.format === "league" && !winner && (scoreA === null || scoreB === null)) throw new InvalidInput("winnerRequired");
    if (t.format === "knockout") {
      const n = nextSlot(m.round, m.position);
      const next = all.find((x) => x.round === n.round && x.position === n.position);
      if (next?.status === "done") throw new InvalidInput("nextPlayed");
      if (next) {
        const field = n.side === "a" ? { entryA: winner } : { entryB: winner };
        await tx.update(matches).set(field).where(eq(matches.id, next.id));
      } else finished = true; // finale gespeeld
    }
    await tx.update(matches).set({ scoreA, scoreB, winner, status: "done", tableLabel: cleanText(input.table, 20) || m.tableLabel }).where(eq(matches.id, m.id));
    if (t.format === "league") finished = all.every((x) => x.id === m.id || x.status !== "pending");
    if (finished) await tx.update(tournaments).set({ status: "finished" }).where(eq(tournaments.id, id));
  });
  await audit(t.businessId, userId, "tournament.result", matchId, { scoreA, scoreB });
}

export async function setMatchTable(userId: string, id: string, matchId: string, table: string) {
  await loadForStaff(userId, id);
  await getDb().update(matches).set({ tableLabel: cleanText(table, 20) || null }).where(and(eq(matches.id, matchId), eq(matches.tournamentId, id)));
}

// ── Inschrijven door spelers ───────────────────────────────────────────

export type RegisterResult = { ok: true } | { ok: false; error: "unverified" | "closed" | "full" | "already" | "nameRequired" };

export async function registerSelf(user: PublicUser, id: string, input: { teamName: string; partner: string }): Promise<RegisterResult> {
  if (!user.emailVerified) return { ok: false, error: "unverified" };
  const t = await load(id).catch(() => null);
  if (!t || t.status !== "open" || !settingsOf(t).selfRegister) return { ok: false, error: "closed" };
  const db = getDb();
  return db.transaction(async (tx) => {
    await tx.select({ id: tournaments.id }).from(tournaments).where(eq(tournaments.id, id)).for("update");
    const es = await tx.select().from(entries).where(and(eq(entries.tournamentId, id), eq(entries.status, "active")));
    if (es.some((e) => e.userId === user.id)) return { ok: false as const, error: "already" as const };
    if (es.length >= t.maxEntries) return { ok: false as const, error: "full" as const };
    const players = [user.displayName.slice(0, 40)];
    if (t.teamSize === 2) {
      const partner = cleanText(input.partner, 40);
      if (!partner) return { ok: false as const, error: "nameRequired" as const };
      players.push(partner);
    }
    const name = cleanText(input.teamName, 60) || players.join(" & ");
    await tx.insert(entries).values({ id: randomUUID(), tournamentId: id, name, players, userId: user.id });
    return { ok: true as const };
  });
}

export async function withdrawSelf(user: PublicUser, id: string) {
  const t = await load(id).catch(() => null);
  if (!t || (t.status !== "open" && t.status !== "draft")) return false;
  await getDb().delete(entries).where(and(eq(entries.tournamentId, id), eq(entries.userId, user.id)));
  return true;
}

export { AccessDenied };
