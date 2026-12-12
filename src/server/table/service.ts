import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import { getDb, schema } from "@/server/db";
import { awardForGame } from "@/server/loyalty/service";
import type { BusinessSettings } from "@/server/db/schema";
import { MAX_PLAYERS, MIN_PLAYERS, allowedModes, rulesForPlayers, scoreHand, scoreMatch, scoreSeries, teamIdsForSeats, type GameMode, type HandInput, type HandResult, type RuleSet101 } from "@/server/game-engine";
import { requirePermission, rulesForBusiness } from "@/server/business/service";
import { cleanText } from "@/server/business/labels";
import type { Viewer } from "./identity";
import type { HandSubmission, TableState } from "./types";

// De spelsessie aan tafel (backlog D1–D7).
// Uitgangspunten uit de Master Prompt (sectie 7 en 8):
// - Een QR-scan geeft nooit automatisch toegang tot een spel: de host keurt goed.
// - Inactiviteit is een signaal, geen bewijs: een spel stopt nooit vanzelf omdat telefoons uit staan.
// - Een tafel vrijgeven raakt nooit een rekening (die bestaat los hiervan, Fase 2).

const { businesses, locations, venueTables, tableQrCodes, tableSessions, sessionParticipants, takeoverRequests, gameSessions, gamePlayers, gameHands, handRevisions, gameResults, auditLogs } = schema;

export class TableError extends Error {
  constructor(public readonly code: string) {
    super(code);
    this.name = "TableError";
  }
}

const DEFAULTS: Required<Pick<BusinessSettings, "takeoverInactivityMinutes" | "takeoverResponseMinutes" | "waitingSessionExpiryMinutes">> = {
  takeoverInactivityMinutes: 10,
  takeoverResponseMinutes: 10,
  waitingSessionExpiryMinutes: 15,
};
const TAKEOVER_COOLDOWN_MIN = 30;
const ACTIVITY_WRITE_EVERY_MS = 60_000;
const MIN = 60_000;
/** Na zoveel tijd zonder teken van leven van de host mag een andere speler de hostrol (scores invoeren) overnemen. */
const HOST_AWAY_MS = 3 * 60_000;

type Db = ReturnType<typeof getDb>;
type SessionRow = typeof tableSessions.$inferSelect;
type ParticipantRow = typeof sessionParticipants.$inferSelect;

function settingsOf(raw: BusinessSettings | null) {
  return { ...DEFAULTS, ...(raw ?? {}) };
}

async function audit(db: Db, businessId: string, actorUserId: string | null, action: string, entityType: string, entityId: string, data?: Record<string, unknown>) {
  await db.insert(auditLogs).values({ id: randomUUID(), businessId, actorUserId, action, entityType, entityId, data: data ?? null });
}

/** Tafel + zaak bij een QR-code, of null als de code niet (meer) geldig is. */
async function resolveTable(db: Db, code: string) {
  if (!/^[A-Za-z0-9_-]{16,32}$/.test(code)) return null;
  const [row] = await db
    .select({ table: venueTables, business: businesses, locationName: locations.name })
    .from(tableQrCodes)
    .innerJoin(venueTables, eq(venueTables.id, tableQrCodes.tableId))
    .innerJoin(locations, eq(locations.id, venueTables.locationId))
    .innerJoin(businesses, eq(businesses.id, venueTables.businessId))
    .where(and(eq(tableQrCodes.code, code), eq(tableQrCodes.active, true), isNull(venueTables.archivedAt)))
    .limit(1);
  return row ?? null;
}

async function requireTable(db: Db, code: string) {
  const t = await resolveTable(db, code);
  if (!t) throw new TableError("tableNotFound");
  if (t.business.status !== "active") throw new TableError("businessInactive");
  return t;
}

/** Actieve sessie (wacht op spelers of spel bezig). Ruimt een verlopen wachtsessie op. */
async function getActiveSession(db: Db, tableId: string, waitingExpiryMin: number): Promise<SessionRow | null> {
  const [s] = await db
    .select()
    .from(tableSessions)
    .where(and(eq(tableSessions.tableId, tableId), inArray(tableSessions.status, ["waiting", "playing"])))
    .orderBy(desc(tableSessions.createdAt))
    .limit(1);
  if (!s) return null;
  if (s.status === "waiting" && Date.now() - s.lastActivityAt.getTime() > waitingExpiryMin * MIN) {
    await db.update(tableSessions).set({ status: "expired", endedAt: new Date(), endReason: "waiting_expired" }).where(eq(tableSessions.id, s.id));
    return null;
  }
  return s;
}

async function participantsOf(db: Db, sessionId: string): Promise<ParticipantRow[]> {
  return db.select().from(sessionParticipants).where(eq(sessionParticipants.tableSessionId, sessionId)).orderBy(asc(sessionParticipants.requestedAt));
}

function isViewer(p: ParticipantRow, v: Viewer) {
  return (v.userId !== null && p.userId === v.userId) || (v.guestHash !== null && p.userId === null && p.guestTokenHash === v.guestHash);
}

function findMe(parts: ParticipantRow[], v: Viewer) {
  return parts.find((p) => isViewer(p, v) && (p.status === "pending" || p.status === "accepted")) ?? null;
}

/** Is deze kijker al deelnemer aan een andere actieve tafel? (één tafel tegelijk, tegen bezet houden op afstand) */
async function activeElsewhere(db: Db, v: Viewer, exceptSessionId: string | null): Promise<boolean> {
  const cond = v.userId ? eq(sessionParticipants.userId, v.userId) : v.guestHash ? eq(sessionParticipants.guestTokenHash, v.guestHash) : null;
  if (!cond) return false;
  const rows = await db
    .select({ id: tableSessions.id })
    .from(sessionParticipants)
    .innerJoin(tableSessions, eq(tableSessions.id, sessionParticipants.tableSessionId))
    .where(and(cond, inArray(sessionParticipants.status, ["pending", "accepted"]), inArray(tableSessions.status, ["waiting", "playing"])));
  return rows.some((r) => r.id !== exceptSessionId);
}

function displayNameFor(v: Viewer, raw: string): string {
  if (v.userId && v.userName) return v.userName;
  const name = cleanText(raw, 40);
  if (name.length < 2) throw new TableError("nameRequired");
  return name;
}

async function touch(db: Db, session: SessionRow, me: ParticipantRow | null, force = false) {
  const now = new Date();
  if (force || now.getTime() - session.lastActivityAt.getTime() > ACTIVITY_WRITE_EVERY_MS) {
    await db.update(tableSessions).set({ lastActivityAt: now }).where(eq(tableSessions.id, session.id));
  }
  if (me && (force || !me.lastSeenAt || now.getTime() - me.lastSeenAt.getTime() > ACTIVITY_WRITE_EVERY_MS)) {
    await db.update(sessionParticipants).set({ lastSeenAt: now }).where(eq(sessionParticipants.id, me.id));
  }
}

async function activeGame(db: Db, sessionId: string) {
  const [g] = await db
    .select()
    .from(gameSessions)
    .where(and(eq(gameSessions.tableSessionId, sessionId), eq(gameSessions.status, "active")))
    .limit(1);
  return g ?? null;
}

async function openTakeover(db: Db, sessionId: string) {
  const [r] = await db
    .select()
    .from(takeoverRequests)
    .where(eq(takeoverRequests.tableSessionId, sessionId))
    .orderBy(desc(takeoverRequests.createdAt))
    .limit(1);
  return r ?? null;
}

// ── State voor de tafelapp ─────────────────────────────────────────────

export async function getTableState(code: string, v: Viewer): Promise<TableState | null> {
  const db = getDb();
  const t = await resolveTable(db, code);
  if (!t) return null;
  const settings = settingsOf(t.business.settings);
  const session = await getActiveSession(db, t.table.id, settings.waitingSessionExpiryMinutes);
  const parts = session ? await participantsOf(db, session.id) : [];
  const me = findMe(parts, v);
  if (session && me) await touch(db, session, me);
  // Geweigerd en nog niet opnieuw gevraagd? Dan tonen we dat, in plaats van stilletjes het formulier.
  const rejected = !me && session?.status === "waiting" ? parts.filter((p) => isViewer(p, v) && p.status === "rejected") : [];

  const state: TableState = {
    serverTime: new Date().toISOString(),
    table: { label: t.table.label, business: t.business.name, location: t.locationName, blocked: t.table.blocked, active: t.business.status === "active" },
    me: {
      loggedIn: v.userId !== null,
      accountName: v.userName,
      participantId: me?.id ?? null,
      status: me?.status ?? (rejected.length ? "rejected" : null),
      isHost: !!me && session?.hostParticipantId === me.id,
    },
    session: null,
    game: null,
    takeover: null,
    canRequestTakeover: false,
    takeoverBlocked: null,
  };
  if (!session) return state;

  const isHost = state.me.isHost;
  state.session = {
    status: session.status as "waiting" | "playing",
    minPlayers: MIN_PLAYERS,
    maxPlayers: MAX_PLAYERS,
    participants: parts
      .filter((p) => p.status === "accepted" || (p.status === "pending" && (isHost || p.id === me?.id)))
      .map((p) => ({
        id: p.id,
        name: p.displayName,
        status: p.status,
        isHost: p.id === session.hostParticipantId,
        isMe: p.id === me?.id,
        guest: p.userId === null,
      })),
  };

  // Overname
  const tk = await openTakeover(db, session.id);
  const requesterIsMe = !!tk && ((v.userId !== null && tk.requestedBy === v.userId) || (v.guestHash !== null && tk.requesterGuestHash === v.guestHash));
  const coolingDown = tk?.status === "still_playing" && Date.now() - (tk.resolvedAt?.getTime() ?? 0) < TAKEOVER_COOLDOWN_MIN * MIN;
  if (tk && (tk.status === "open" || (coolingDown && requesterIsMe))) {
    state.takeover = {
      status: tk.status as "open" | "still_playing",
      respondBy: tk.respondBy.toISOString(),
      mine: requesterIsMe,
      canClaim: requesterIsMe && tk.status === "open" && tk.respondBy.getTime() <= Date.now(),
      requesterName: tk.requesterName,
    };
  }
  if (!me && !(tk?.status === "open" && requesterIsMe)) {
    const inactiveMs = Date.now() - session.lastActivityAt.getTime();
    if (coolingDown) state.takeoverBlocked = "cooldown";
    else if (inactiveMs < settings.takeoverInactivityMinutes * MIN) state.takeoverBlocked = "recentActivity";
    else state.canRequestTakeover = tk?.status !== "open";
  }

  // Spel: alleen zichtbaar voor deelnemers (scores zijn geen openbare informatie)
  if (session.status === "playing" && me?.status === "accepted") {
    const game = await activeGame(db, session.id);
    if (game) {
      const host = parts.find((p) => p.id === session.hostParticipantId);
      state.game = {
        ...(await buildGameState(db, game, parts, me.id)),
        confirmationRequired: !!t.business.settings?.scoreConfirmationRequired,
        calculator: t.business.settings?.calculatorEnabled !== false,
        // toegestaan door de zaak; of het werkt (AI-sleutel of geleerde voorbeelden) bepaalt de telefoon zelf
        camera: t.business.settings?.calculatorEnabled !== false && t.business.settings?.cameraEnabled !== false,
        scoreEntry: game.scoreEntry,
        hostName: host?.displayName ?? null,
        hostAway: !host || !host.lastSeenAt || Date.now() - host.lastSeenAt.getTime() > HOST_AWAY_MS,
      };
    }
  }
  return state;
}

async function buildGameState(
  db: Db,
  game: typeof gameSessions.$inferSelect,
  parts: ParticipantRow[],
  meId: string,
): Promise<Omit<NonNullable<TableState["game"]>, "confirmationRequired" | "scoreEntry" | "hostName" | "hostAway" | "calculator" | "camera">> {
  const rules = game.rules as RuleSet101;
  const players = await db.select().from(gamePlayers).where(eq(gamePlayers.gameSessionId, game.id)).orderBy(asc(gamePlayers.seat));
  const hands = await db.select().from(gameHands).where(eq(gameHands.gameSessionId, game.id)).orderBy(asc(gameHands.matchNo), asc(gameHands.handNo));
  const nameOf = (pid: string | null) => (pid ? (parts.find((p) => p.id === pid)?.displayName ?? "?") : null);

  const matchNos = [...new Set(hands.map((h) => h.matchNo))];
  const matches = matchNos.map((m) => scoreMatch(rules, hands.filter((h) => h.matchNo === m).map((h) => h.input as HandInput)));
  const teamIds = [...new Set(players.map((p) => p.teamId))];
  const series = scoreSeries(rules, matches, teamIds);
  const last = matches.at(-1);
  const currentMatch = Math.max(1, matchNos.at(-1) ?? 1);

  return {
    rules,
    mode: game.mode,
    teamIds,
    players: players.map((p) => ({ id: p.participantId, name: nameOf(p.participantId)!, team: p.teamId, seat: p.seat })),
    hands: hands.map((h) => ({
      id: h.id,
      matchNo: h.matchNo,
      handNo: h.handNo,
      input: h.input as HandInput,
      result: h.result as HandResult,
      revision: h.revision,
      enteredBy: nameOf(h.enteredBy)!,
      confirmedBy: nameOf(h.confirmedBy),
      enteredByMe: h.enteredBy === meId,
    })),
    currentMatch,
    handsInCurrentMatch: last?.handsPlayed ?? 0,
    matchTotals: last?.teamTotals ?? Object.fromEntries(teamIds.map((t) => [t, 0])),
    matchComplete: last?.complete ?? false,
    matchWinner: last?.winnerTeamId ?? null,
    matchDraw: last?.draw ?? false,
    canPlayExtraHand: (last?.canPlayExtraHand ?? false) && !series.complete,
    extraHands: last?.extraHands ?? 0,
    seriesWins: series.matchWins,
    seriesComplete: series.complete,
    seriesWinner: series.winnerTeamId,
  };
}

// ── Sessie starten en deelnemen ────────────────────────────────────────

export async function startSession(code: string, v: Viewer, rawName: string) {
  const db = getDb();
  const t = await requireTable(db, code);
  if (t.table.blocked) throw new TableError("tableBlocked");
  const settings = settingsOf(t.business.settings);
  const name = displayNameFor(v, rawName);
  if (await activeElsewhere(db, v, null)) throw new TableError("activeElsewhere");
  await db.transaction(async (tx) => {
    // Vergrendel de tafel, zodat twee mensen niet tegelijk een sessie starten.
    await tx.select({ id: venueTables.id }).from(venueTables).where(eq(venueTables.id, t.table.id)).for("update");
    const existing = await getActiveSession(tx as unknown as Db, t.table.id, settings.waitingSessionExpiryMinutes);
    if (existing) throw new TableError("tableBusy");
    const sessionId = randomUUID();
    const participantId = randomUUID();
    await tx.insert(tableSessions).values({ id: sessionId, businessId: t.business.id, tableId: t.table.id, status: "waiting", hostParticipantId: participantId });
    await tx.insert(sessionParticipants).values({
      id: participantId,
      tableSessionId: sessionId,
      userId: v.userId,
      guestName: v.userId ? null : name,
      guestTokenHash: v.userId ? null : v.guestHash,
      displayName: name,
      status: "accepted",
      decidedAt: new Date(),
      lastSeenAt: new Date(),
    });
    await audit(tx as unknown as Db, t.business.id, v.userId, "session.start", "table_session", sessionId, { table: t.table.label });
  });
}

async function loadSessionForViewer(code: string, v: Viewer) {
  const db = getDb();
  const t = await requireTable(db, code);
  const settings = settingsOf(t.business.settings);
  const session = await getActiveSession(db, t.table.id, settings.waitingSessionExpiryMinutes);
  if (!session) throw new TableError("noSession");
  const parts = await participantsOf(db, session.id);
  const me = findMe(parts, v);
  return { db, t, settings, session, parts, me };
}

export async function requestJoin(code: string, v: Viewer, rawName: string) {
  const { db, t, session, parts, me } = await loadSessionForViewer(code, v);
  if (session.status !== "waiting") throw new TableError("gameStarted");
  if (me) return;
  const name = displayNameFor(v, rawName);
  if (await activeElsewhere(db, v, session.id)) throw new TableError("activeElsewhere");
  // Wie al geweigerd is, kan niet eindeloos opnieuw vragen.
  const rejectedBefore = parts.filter((p) => isViewer(p, v) && p.status === "rejected").length;
  if (rejectedBefore >= 2) throw new TableError("tooManyRequests");
  if (parts.filter((p) => p.status === "pending").length >= 8) throw new TableError("tooManyRequests");
  await db.insert(sessionParticipants).values({
    id: randomUUID(),
    tableSessionId: session.id,
    userId: v.userId,
    guestName: v.userId ? null : name,
    guestTokenHash: v.userId ? null : v.guestHash,
    displayName: name,
    status: "pending",
    lastSeenAt: new Date(),
  });
  await audit(db, t.business.id, v.userId, "session.join_request", "table_session", session.id);
}

export async function decideJoin(code: string, v: Viewer, participantId: string, accept: boolean) {
  const { db, t, session, parts, me } = await loadSessionForViewer(code, v);
  if (!me || session.hostParticipantId !== me.id) throw new TableError("notHost");
  if (session.status !== "waiting") throw new TableError("gameStarted");
  const target = parts.find((p) => p.id === participantId && p.status === "pending");
  if (!target) throw new TableError("requestGone");
  if (accept && parts.filter((p) => p.status === "accepted").length >= MAX_PLAYERS) throw new TableError("tableFull");
  await db
    .update(sessionParticipants)
    .set({ status: accept ? "accepted" : "rejected", decidedAt: new Date(), decidedBy: me.id })
    .where(eq(sessionParticipants.id, target.id));
  await touch(db, session, me, true);
  await audit(db, t.business.id, v.userId, accept ? "session.accept" : "session.reject", "session_participant", target.id);
}

/** Verlaten vóór de start. Gaat de host weg, dan wordt de volgende geaccepteerde speler host; anders vervalt de sessie. */
export async function leaveSession(code: string, v: Viewer) {
  const { db, t, session, parts, me } = await loadSessionForViewer(code, v);
  if (!me) return;
  if (session.status !== "waiting") throw new TableError("gameStarted");
  await db.update(sessionParticipants).set({ status: "left" }).where(eq(sessionParticipants.id, me.id));
  if (session.hostParticipantId === me.id) {
    const next = parts.find((p) => p.id !== me.id && p.status === "accepted");
    if (next) await db.update(tableSessions).set({ hostParticipantId: next.id, lastActivityAt: new Date() }).where(eq(tableSessions.id, session.id));
    else await db.update(tableSessions).set({ status: "expired", endedAt: new Date(), endReason: "host_left" }).where(eq(tableSessions.id, session.id));
  }
  await audit(db, t.business.id, v.userId, "session.leave", "table_session", session.id);
}

export async function startGame(code: string, v: Viewer, requestedMode: GameMode = "teams", scoreEntry: "everyone" | "host" = "everyone") {
  const { db, t, session, parts, me } = await loadSessionForViewer(code, v);
  if (!me || session.hostParticipantId !== me.id) throw new TableError("notHost");
  if (session.status !== "waiting") throw new TableError("gameStarted");
  const accepted = parts.filter((p) => p.status === "accepted");
  const modes = allowedModes(accepted.length);
  if (!modes.length) throw new TableError("wrongPlayerCount");
  // Met 3 spelers kan alleen "ieder voor zich"; met 4 kiest de host.
  const mode: GameMode = modes.includes(requestedMode) ? requestedMode : modes[0];
  // Het spel krijgt een kopie van de regels van de zaak, aangepast aan het aantal spelers; latere wijzigingen raken dit spel niet.
  const rules = rulesForPlayers(rulesForBusiness(t.business.settings), mode, accepted.length);
  const teamIds = teamIdsForSeats(mode, accepted.length);
  const gameId = randomUUID();
  await db.transaction(async (tx) => {
    await tx.update(tableSessions).set({ status: "playing", startedAt: new Date(), lastActivityAt: new Date() }).where(eq(tableSessions.id, session.id));
    // Openstaande verzoeken vervallen: na de start is de tafel vergrendeld voor nieuwe deelnemers.
    await tx
      .update(sessionParticipants)
      .set({ status: "rejected", decidedAt: new Date() })
      .where(and(eq(sessionParticipants.tableSessionId, session.id), eq(sessionParticipants.status, "pending")));
    await tx.insert(gameSessions).values({
      id: gameId,
      businessId: t.business.id,
      tableSessionId: session.id,
      gameType: "okey101",
      mode,
      scoreEntry,
      ruleSetId: rules.id,
      ruleSetVersion: rules.version,
      rules,
    });
    // Teams: teamgenoten tegenover elkaar (stoel 1+3 en 2+4). Solo: ieder een eigen "team".
    for (const [i, p] of accepted.entries()) {
      await tx.insert(gamePlayers).values({ id: randomUUID(), gameSessionId: gameId, participantId: p.id, teamId: teamIds[i], seat: i + 1 });
    }
  });
  await audit(db, t.business.id, v.userId, "game.start", "game_session", gameId, { mode, players: accepted.length, scoreEntry });
}

/** Teams wisselen vóór de start: zet een speler op een andere stoel (host). */
export async function moveSeat(code: string, v: Viewer, participantId: string, direction: -1 | 1) {
  const { db, session, parts, me } = await loadSessionForViewer(code, v);
  if (!me || session.hostParticipantId !== me.id) throw new TableError("notHost");
  if (session.status !== "waiting") throw new TableError("gameStarted");
  const accepted = parts.filter((p) => p.status === "accepted");
  const i = accepted.findIndex((p) => p.id === participantId);
  const j = i + direction;
  if (i < 0 || j < 0 || j >= accepted.length) return;
  // De volgorde is de aanvraagtijd: wissel die van de twee spelers om.
  const a = accepted[i];
  const b = accepted[j];
  await db.update(sessionParticipants).set({ requestedAt: b.requestedAt }).where(eq(sessionParticipants.id, a.id));
  await db.update(sessionParticipants).set({ requestedAt: a.requestedAt }).where(eq(sessionParticipants.id, b.id));
  await touch(db, session, me, true);
}

// ── Scores ─────────────────────────────────────────────────────────────

async function requirePlaying(code: string, v: Viewer) {
  const ctx = await loadSessionForViewer(code, v);
  if (!ctx.me || ctx.me.status !== "accepted") throw new TableError("notParticipant");
  if (ctx.session.status !== "playing") throw new TableError("noGame");
  const game = await activeGame(ctx.db, ctx.session.id);
  if (!game) throw new TableError("noGame");
  return { ...ctx, me: ctx.me, game };
}

export async function saveHand(code: string, v: Viewer, sub: HandSubmission) {
  const { db, t, session, me, game } = await requirePlaying(code, v);
  if (game.scoreEntry === "host" && session.hostParticipantId !== me.id) throw new TableError("hostOnly");
  const rules = game.rules as RuleSet101;
  const players = await db.select().from(gamePlayers).where(eq(gamePlayers.gameSessionId, game.id));
  const ids = new Set(players.map((p) => p.participantId));
  if (sub.players.length !== players.length || sub.players.some((p) => !ids.has(p.playerId))) throw new TableError("invalidHand");
  const input: HandInput = {
    players: players.map((gp) => {
      const s = sub.players.find((p) => p.playerId === gp.participantId)!;
      return {
        playerId: gp.participantId,
        teamId: gp.teamId,
        state: s.state,
        handSum: Math.max(0, Math.min(9999, Math.floor(Number(s.handSum) || 0))),
        okeyLeft: !!s.okeyLeft,
      };
    }),
    finisherId: sub.finisherId,
    finishType: sub.finisherId ? sub.finishType : "normal",
    extraPenalties: (sub.extraPenalties ?? []).slice(0, 20).filter((e) => ids.has(e.playerId)),
    ...(sub.voided ? { voided: true } : {}),
  };
  let result;
  try {
    result = scoreHand(rules, input);
  } catch {
    throw new TableError("invalidHand");
  }

  await db.transaction(async (tx) => {
    // Vergrendel het spel: twee spelers die tegelijk een hand opslaan krijgen nooit hetzelfde handnummer.
    await tx.select({ id: gameSessions.id }).from(gameSessions).where(eq(gameSessions.id, game.id)).for("update");
    const all = await tx.select({ id: gameHands.id, matchNo: gameHands.matchNo, input: gameHands.input, confirmedBy: gameHands.confirmedBy }).from(gameHands).where(eq(gameHands.gameSessionId, game.id)).orderBy(asc(gameHands.matchNo), asc(gameHands.handNo));
    const inputsOf = (m: number) => all.filter((h) => h.matchNo === m).map((h) => h.input as HandInput);
    /** De hele wedstrijd moet na de wijziging nog kloppen (bijv. extra hand alleen bij gelijke stand). */
    const assertMatch = (inputs: HandInput[]) => {
      try {
        scoreMatch(rules, inputs);
      } catch {
        throw new TableError("invalidHand");
      }
    };
    if (sub.handId) {
      const [hand] = await tx.select().from(gameHands).where(and(eq(gameHands.id, sub.handId), eq(gameHands.gameSessionId, game.id))).limit(1);
      if (!hand) throw new TableError("invalidHand");
      if (sub.revision != null && sub.revision !== hand.revision) throw new TableError("conflict");
      assertMatch(all.filter((h) => h.matchNo === hand.matchNo).map((h) => (h.id === hand.id ? input : (h.input as HandInput))));
      await tx.insert(handRevisions).values({ id: randomUUID(), gameHandId: hand.id, revision: hand.revision, input: hand.input as HandInput, changedBy: me.id });
      await tx
        .update(gameHands)
        .set({ input, result, revision: hand.revision + 1, enteredBy: me.id, confirmedBy: null, confirmedAt: null })
        .where(eq(gameHands.id, hand.id));
    } else {
      if (t.business.settings?.scoreConfirmationRequired && all.some((h) => !h.confirmedBy)) throw new TableError("confirmFirst");
      const lastMatch = all.reduce((m, h) => Math.max(m, h.matchNo), 1);
      const lastResult = scoreMatch(rules, inputsOf(lastMatch));
      let matchNo = lastMatch;
      if (lastResult.complete) {
        // Is de serie al beslist? Dan geen nieuwe handen meer.
        const nos = [...new Set(all.map((h) => h.matchNo))];
        const series = scoreSeries(rules, nos.map((m) => scoreMatch(rules, inputsOf(m))), [...new Set(players.map((p) => p.teamId))]);
        if (series.complete) throw new TableError("seriesComplete");
        // Gelijkspel: de spelers kiezen zelf voor een extra hand; anders begint de volgende wedstrijd.
        if (!(sub.extraHand && lastResult.canPlayExtraHand)) matchNo = lastMatch + 1;
      }
      assertMatch([...inputsOf(matchNo), input]);
      const handNo = inputsOf(matchNo).length + 1;
      await tx.insert(gameHands).values({ id: randomUUID(), gameSessionId: game.id, matchNo, handNo, input, result, enteredBy: me.id });
    }
  });
  await touch(db, session, me, true);
  await audit(db, t.business.id, v.userId, sub.handId ? "hand.edit" : "hand.add", "game_session", game.id);
}

/** De host is weg (telefoon leeg, vertrokken): een andere speler neemt de hostrol over, zodat het spel niet vastloopt. */
export async function claimHost(code: string, v: Viewer) {
  const { db, t, session, parts, me } = await requirePlaying(code, v);
  if (session.hostParticipantId === me.id) return;
  const host = parts.find((p) => p.id === session.hostParticipantId);
  if (host && host.status === "accepted" && host.lastSeenAt && Date.now() - host.lastSeenAt.getTime() <= HOST_AWAY_MS) throw new TableError("hostActive");
  await db.update(tableSessions).set({ hostParticipantId: me.id, lastActivityAt: new Date() }).where(eq(tableSessions.id, session.id));
  await audit(db, t.business.id, v.userId, "session.host_takeover", "table_session", session.id, { from: host?.id ?? null, to: me.id });
}

export async function confirmHand(code: string, v: Viewer, handId: string) {
  const { db, session, me, game } = await requirePlaying(code, v);
  const [hand] = await db.select().from(gameHands).where(and(eq(gameHands.id, handId), eq(gameHands.gameSessionId, game.id))).limit(1);
  if (!hand) throw new TableError("invalidHand");
  if (hand.enteredBy === me.id) throw new TableError("ownHand");
  await db.update(gameHands).set({ confirmedBy: me.id, confirmedAt: new Date() }).where(eq(gameHands.id, hand.id));
  await touch(db, session, me, true);
}

/** Spel beëindigen: uitslag opslaan, sessie sluiten, tafel weer vrij. Iedere deelnemer mag dit. */
export async function endGame(code: string, v: Viewer) {
  const { db, t, session, me, game } = await requirePlaying(code, v);
  await finishGame(db, game, "finished");
  await db.update(tableSessions).set({ status: "ended", endedAt: new Date(), endReason: "game_ended", lastActivityAt: new Date() }).where(eq(tableSessions.id, session.id));
  await audit(db, t.business.id, v.userId, "game.end", "game_session", game.id, { by: me.id });
  await awardForGame(game.id); // spaarpunten (als de zaak dat aan heeft)
}

async function finishGame(db: Db, game: typeof gameSessions.$inferSelect, status: "finished" | "abandoned") {
  const rules = game.rules as RuleSet101;
  const hands = await db.select().from(gameHands).where(eq(gameHands.gameSessionId, game.id));
  const matchNos = [...new Set(hands.map((h) => h.matchNo))].sort((a, b) => a - b);
  const matches = matchNos.map((m) => scoreMatch(rules, hands.filter((h) => h.matchNo === m).map((h) => h.input as HandInput)));
  const players = await db.select({ teamId: gamePlayers.teamId }).from(gamePlayers).where(eq(gamePlayers.gameSessionId, game.id));
  const teamIds = [...new Set(players.map((p) => p.teamId))];
  const totals: Record<string, number> = Object.fromEntries(teamIds.map((t) => [t, 0]));
  for (const m of matches) for (const [k, n] of Object.entries(m.teamTotals)) totals[k] = (totals[k] ?? 0) + n;
  const series = scoreSeries(rules, matches, teamIds);
  let winner = series.winnerTeamId;
  if (!winner && hands.length) {
    const sorted = Object.entries(totals).sort((a, b) => a[1] - b[1]);
    winner = sorted[0][1] === sorted[1]?.[1] ? null : sorted[0][0];
  }
  await db.update(gameSessions).set({ status, endedAt: new Date() }).where(eq(gameSessions.id, game.id));
  if (hands.length) await db.insert(gameResults).values({ id: randomUUID(), gameSessionId: game.id, winnerTeamId: winner, totals });
}

// ── Tafelovername ──────────────────────────────────────────────────────

export async function requestTakeover(code: string, v: Viewer, rawName: string) {
  const { db, t, settings, session, me } = await loadSessionForViewer(code, v);
  if (me) throw new TableError("alreadyParticipant");
  const name = displayNameFor(v, rawName);
  const tk = await openTakeover(db, session.id);
  if (tk?.status === "open") throw new TableError("takeoverPending");
  if (tk?.status === "still_playing" && Date.now() - (tk.resolvedAt?.getTime() ?? 0) < TAKEOVER_COOLDOWN_MIN * MIN) throw new TableError("takeoverCooldown");
  if (Date.now() - session.lastActivityAt.getTime() < settings.takeoverInactivityMinutes * MIN) throw new TableError("recentActivity");
  if (await activeElsewhere(db, v, null)) throw new TableError("activeElsewhere");
  await db.insert(takeoverRequests).values({
    id: randomUUID(),
    tableSessionId: session.id,
    requestedBy: v.userId,
    requesterGuestHash: v.userId ? null : v.guestHash,
    requesterName: name,
    respondBy: new Date(Date.now() + settings.takeoverResponseMinutes * MIN),
  });
  await audit(db, t.business.id, v.userId, "takeover.request", "table_session", session.id);
}

export async function respondStillPlaying(code: string, v: Viewer) {
  const { db, t, session, me } = await loadSessionForViewer(code, v);
  if (!me || me.status !== "accepted") throw new TableError("notParticipant");
  const tk = await openTakeover(db, session.id);
  if (!tk || tk.status !== "open") return;
  await db.update(takeoverRequests).set({ status: "still_playing", resolvedAt: new Date(), resolvedBy: me.id }).where(eq(takeoverRequests.id, tk.id));
  await touch(db, session, me, true);
  await audit(db, t.business.id, v.userId, "takeover.still_playing", "table_session", session.id);
}

/** Na afloop van de reactietijd zonder "Wij spelen nog": oude sessie wordt overgenomen, aanvrager wordt host. */
export async function claimTakeover(code: string, v: Viewer) {
  const { db, t, session } = await loadSessionForViewer(code, v);
  const tk = await openTakeover(db, session.id);
  const mine = !!tk && ((v.userId !== null && tk.requestedBy === v.userId) || (v.guestHash !== null && tk.requesterGuestHash === v.guestHash));
  if (!tk || !mine || tk.status !== "open") throw new TableError("noTakeover");
  if (tk.respondBy.getTime() > Date.now()) throw new TableError("takeoverWaiting");
  // Was er na het verzoek toch activiteit aan tafel? Dan gaat de overname niet door.
  if (session.lastActivityAt.getTime() > tk.createdAt.getTime() + 1000) {
    await db.update(takeoverRequests).set({ status: "still_playing", resolvedAt: new Date() }).where(eq(takeoverRequests.id, tk.id));
    throw new TableError("recentActivity");
  }
  const game = await activeGame(db, session.id);
  if (game) await finishGame(db, game, "abandoned");
  await db.update(takeoverRequests).set({ status: "approved", resolvedAt: new Date() }).where(eq(takeoverRequests.id, tk.id));
  await db.update(tableSessions).set({ status: "taken_over", endedAt: new Date(), endReason: "takeover" }).where(eq(tableSessions.id, session.id));
  await audit(db, t.business.id, v.userId, "takeover.approved", "table_session", session.id);
  await startSession(code, v, tk.requesterName);
}

// ── Horeca: tafel vrijgeven ────────────────────────────────────────────

export interface TableLiveStatus {
  tableId: string;
  status: "free" | "waiting" | "playing" | "takeover";
  players: number;
  startedAt: string | null;
  lastActivityAt: string | null;
  nowAt: string;
}

/** Live status van alle tafels van een zaak, voor het dashboard. */
export async function getLiveStatuses(userId: string, businessId: string): Promise<Record<string, TableLiveStatus>> {
  await requirePermission(userId, businessId, "business.view");
  const db = getDb();
  const sessions = await db
    .select()
    .from(tableSessions)
    .where(and(eq(tableSessions.businessId, businessId), inArray(tableSessions.status, ["waiting", "playing"])));
  const out: Record<string, TableLiveStatus> = {};
  for (const s of sessions) {
    const count = (await db.select({ id: sessionParticipants.id }).from(sessionParticipants).where(and(eq(sessionParticipants.tableSessionId, s.id), eq(sessionParticipants.status, "accepted")))).length;
    const tk = await openTakeover(db, s.id);
    out[s.tableId] = {
      tableId: s.tableId,
      status: tk?.status === "open" ? "takeover" : s.status === "playing" ? "playing" : "waiting",
      players: count,
      startedAt: s.startedAt?.toISOString() ?? null,
      lastActivityAt: s.lastActivityAt.toISOString(),
      nowAt: new Date().toISOString(),
    };
  }
  return out;
}

export async function releaseTable(userId: string, businessId: string, tableId: string, rawReason: string) {
  await requirePermission(userId, businessId, "tables.block");
  const reason = cleanText(rawReason, 200);
  if (reason.length < 2) throw new TableError("reasonRequired");
  const db = getDb();
  const [table] = await db.select().from(venueTables).where(and(eq(venueTables.id, tableId), eq(venueTables.businessId, businessId))).limit(1);
  if (!table) throw new TableError("tableNotFound");
  const sessions = await db.select().from(tableSessions).where(and(eq(tableSessions.tableId, tableId), inArray(tableSessions.status, ["waiting", "playing"])));
  for (const s of sessions) {
    const game = await activeGame(db, s.id);
    if (game) await finishGame(db, game, "abandoned");
    await db.update(tableSessions).set({ status: "released", endedAt: new Date(), endReason: reason, endedBy: userId }).where(eq(tableSessions.id, s.id));
    await db.update(takeoverRequests).set({ status: "staff_decided", resolvedAt: new Date(), resolvedBy: userId }).where(and(eq(takeoverRequests.tableSessionId, s.id), eq(takeoverRequests.status, "open")));
    await audit(db, businessId, userId, "table.release", "table_session", s.id, { reason, table: table.label });
  }
  return sessions.length;
}
