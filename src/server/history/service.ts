import "server-only";
import { and, desc, eq, gte, inArray } from "drizzle-orm";
import { getDb } from "@/server/db";
import * as schema from "@/server/db/schema";
import type { HandInput, HandResult } from "@/server/game-engine";
import { AccessDenied, getRole, requirePermission } from "@/server/business/service";
import { buildBusinessStats, buildPersonalStats, type BusinessStats, type MyGameSummary, type PersonalStats } from "./aggregate";

// Spelgeschiedenis (voor spelers met een account) en statistieken (voor de zaak).
// Alleen lezen. Toegang wordt hier op de server gecontroleerd.

const { businesses, venueTables, tableSessions, sessionParticipants, gameSessions, gamePlayers, gameHands, gameResults } = schema;

export interface GameListItem {
  id: string;
  startedAt: string;
  endedAt: string | null;
  status: "active" | "finished" | "abandoned";
  mode: "solo" | "teams";
  businessName: string;
  tableLabel: string;
  players: { name: string; team: string }[];
  totals: Record<string, number> | null;
  winnerTeamId: string | null;
  hands: number;
  myTeam?: string;
}

/** Basisgegevens van een lijst spellen (namen, tafel, uitslag, aantal handen). */
async function describeGames(gameIds: string[]): Promise<Map<string, GameListItem>> {
  const out = new Map<string, GameListItem>();
  if (!gameIds.length) return out;
  const db = getDb();
  const games = await db
    .select({ g: gameSessions, businessName: businesses.name, tableLabel: venueTables.label })
    .from(gameSessions)
    .innerJoin(businesses, eq(businesses.id, gameSessions.businessId))
    .innerJoin(tableSessions, eq(tableSessions.id, gameSessions.tableSessionId))
    .innerJoin(venueTables, eq(venueTables.id, tableSessions.tableId))
    .where(inArray(gameSessions.id, gameIds));
  const players = await db
    .select({ gameId: gamePlayers.gameSessionId, team: gamePlayers.teamId, seat: gamePlayers.seat, name: sessionParticipants.displayName })
    .from(gamePlayers)
    .innerJoin(sessionParticipants, eq(sessionParticipants.id, gamePlayers.participantId))
    .where(inArray(gamePlayers.gameSessionId, gameIds));
  const results = await db.select().from(gameResults).where(inArray(gameResults.gameSessionId, gameIds));
  const hands = await db.select({ gameId: gameHands.gameSessionId, input: gameHands.input, result: gameHands.result }).from(gameHands).where(inArray(gameHands.gameSessionId, gameIds));
  for (const { g, businessName, tableLabel } of games) {
    const r = results.find((x) => x.gameSessionId === g.id);
    // Lopend of zonder eindstand opgeslagen spel: tel de stand op uit de handen (zonder winnaar).
    const own = hands.filter((h) => h.gameId === g.id);
    let totals = r?.totals ?? null;
    if (!totals && own.length) {
      totals = {};
      for (const h of own) for (const [k, n] of Object.entries((h.result as HandResult).teamTotals)) totals[k] = (totals[k] ?? 0) + n;
    }
    out.set(g.id, {
      id: g.id,
      startedAt: g.startedAt.toISOString(),
      endedAt: g.endedAt?.toISOString() ?? null,
      status: g.status,
      mode: g.mode,
      businessName,
      tableLabel,
      players: players.filter((p) => p.gameId === g.id).sort((a, b) => a.seat - b.seat).map((p) => ({ name: p.name, team: p.team })),
      totals,
      winnerTeamId: r?.winnerTeamId ?? null,
      hands: own.filter((h) => !(h.input as HandInput).voided).length,
    });
  }
  return out;
}

// ── Mijn spellen ───────────────────────────────────────────────────────

export async function getMyHistory(userId: string, limit = 50): Promise<{ games: GameListItem[]; stats: PersonalStats }> {
  const db = getDb();
  const mine = await db
    .select({ gameId: gamePlayers.gameSessionId, participantId: gamePlayers.participantId, team: gamePlayers.teamId, startedAt: gameSessions.startedAt })
    .from(gamePlayers)
    .innerJoin(sessionParticipants, eq(sessionParticipants.id, gamePlayers.participantId))
    .innerJoin(gameSessions, eq(gameSessions.id, gamePlayers.gameSessionId))
    .where(eq(sessionParticipants.userId, userId))
    .orderBy(desc(gameSessions.startedAt))
    .limit(500);
  const ids = mine.map((m) => m.gameId);
  const described = await describeGames(ids);
  const hands = ids.length ? await db.select({ gameId: gameHands.gameSessionId, input: gameHands.input }).from(gameHands).where(inArray(gameHands.gameSessionId, ids)) : [];

  const summaries: MyGameSummary[] = mine.map((m) => {
    const g = described.get(m.gameId);
    const myHands = hands.filter((h) => h.gameId === m.gameId).map((h) => h.input as HandInput).filter((h) => !h.voided);
    const mineOut = myHands.filter((h) => h.finisherId === m.participantId);
    return {
      status: g?.status ?? "abandoned",
      myTeam: m.team,
      winnerTeamId: g?.winnerTeamId ?? null,
      hasResult: !!g?.totals,
      myFinishes: mineOut.length,
      myOkeyFinishes: mineOut.filter((h) => h.finishType === "okey" || h.finishType === "eldenOkey").length,
      hands: myHands.length,
    };
  });
  return {
    games: mine.slice(0, limit).flatMap((m) => {
      const g = described.get(m.gameId);
      return g ? [{ ...g, myTeam: m.team }] : [];
    }),
    stats: buildPersonalStats(summaries),
  };
}

// ── Eén spel bekijken ──────────────────────────────────────────────────

export interface GameDetail extends GameListItem {
  businessId: string;
  handList: { matchNo: number; handNo: number; voided: boolean; teamTotals: Record<string, number>; players: { name: string; points: number; breakdown: string[] }[] }[];
}

/** Mag alleen: wie meespeelde (met account) of een medewerker van de zaak. */
export async function getGameDetail(userId: string, gameId: string): Promise<GameDetail> {
  const db = getDb();
  const [g] = await db.select({ businessId: gameSessions.businessId }).from(gameSessions).where(eq(gameSessions.id, gameId)).limit(1);
  if (!g) throw new AccessDenied();
  const [played] = await db
    .select({ id: gamePlayers.id })
    .from(gamePlayers)
    .innerJoin(sessionParticipants, eq(sessionParticipants.id, gamePlayers.participantId))
    .where(and(eq(gamePlayers.gameSessionId, gameId), eq(sessionParticipants.userId, userId)))
    .limit(1);
  if (!played && !(await getRole(userId, g.businessId))) throw new AccessDenied();

  const base = (await describeGames([gameId])).get(gameId)!;
  const names = await db
    .select({ id: gamePlayers.participantId, name: sessionParticipants.displayName })
    .from(gamePlayers)
    .innerJoin(sessionParticipants, eq(sessionParticipants.id, gamePlayers.participantId))
    .where(eq(gamePlayers.gameSessionId, gameId));
  const nameOf = (id: string) => names.find((n) => n.id === id)?.name ?? "?";
  const hands = await db.select().from(gameHands).where(eq(gameHands.gameSessionId, gameId));
  hands.sort((a, b) => a.matchNo - b.matchNo || a.handNo - b.handNo);
  return {
    ...base,
    businessId: g.businessId,
    handList: hands.map((h) => {
      const r = h.result as HandResult;
      return {
        matchNo: h.matchNo,
        handNo: h.handNo,
        voided: !!(h.input as HandInput).voided,
        teamTotals: r.teamTotals,
        players: r.players.map((p) => ({ name: nameOf(p.playerId), points: p.points, breakdown: p.breakdown })),
      };
    }),
  };
}

// ── Statistieken van de zaak ───────────────────────────────────────────

export const STAT_PERIODS = [7, 30, 90, 365] as const;

export async function getBusinessStats(
  userId: string,
  businessId: string,
  days: number,
): Promise<{ stats: BusinessStats; tables: Record<string, string>; recent: GameListItem[]; timezone: string }> {
  await requirePermission(userId, businessId, "business.view");
  const db = getDb();
  const since = new Date(Date.now() - days * 24 * 3600_000);
  const [biz] = await db.select({ tz: businesses.timezone }).from(businesses).where(eq(businesses.id, businessId)).limit(1);
  const timezone = biz?.tz || "Europe/Amsterdam";

  const sessions = await db
    .select({ id: tableSessions.id, tableId: tableSessions.tableId, startedAt: tableSessions.startedAt, endedAt: tableSessions.endedAt, createdAt: tableSessions.createdAt, lastActivityAt: tableSessions.lastActivityAt })
    .from(tableSessions)
    .where(and(eq(tableSessions.businessId, businessId), gte(tableSessions.createdAt, since)))
    .limit(20_000);
  const sessionIds = sessions.map((s) => s.id);
  const games = sessionIds.length
    ? await db
        .select({ id: gameSessions.id, tableSessionId: gameSessions.tableSessionId, status: gameSessions.status, startedAt: gameSessions.startedAt })
        .from(gameSessions)
        .where(and(eq(gameSessions.businessId, businessId), gte(gameSessions.startedAt, since)))
    : [];
  const gameIds = games.map((g) => g.id);
  const hands = gameIds.length ? await db.select({ gameId: gameHands.gameSessionId, input: gameHands.input }).from(gameHands).where(inArray(gameHands.gameSessionId, gameIds)) : [];
  const parts = sessionIds.length
    ? await db
        .select({ tableSessionId: sessionParticipants.tableSessionId, userId: sessionParticipants.userId, status: sessionParticipants.status })
        .from(sessionParticipants)
        .where(inArray(sessionParticipants.tableSessionId, sessionIds))
    : [];
  const tableRows = await db.select({ id: venueTables.id, label: venueTables.label }).from(venueTables).where(eq(venueTables.businessId, businessId));

  const stats = buildBusinessStats(
    sessions,
    games.map((g) => ({ ...g, hands: hands.filter((h) => h.gameId === g.id && !(h.input as HandInput).voided).length })),
    parts,
    timezone,
  );
  const recentIds = [...games].sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime()).slice(0, 20).map((g) => g.id);
  const described = await describeGames(recentIds);
  return {
    stats,
    tables: Object.fromEntries(tableRows.map((t) => [t.id, t.label])),
    recent: recentIds.flatMap((id) => (described.has(id) ? [described.get(id)!] : [])),
    timezone,
  };
}
