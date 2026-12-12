import "server-only";
import { randomUUID } from "node:crypto";
import { and, desc, eq, gte, inArray, isNull, sql, sum } from "drizzle-orm";
import { getDb, schema } from "@/server/db";
import { AccessDenied, InvalidInput, requirePermission } from "@/server/business/service";
import { cleanText } from "@/server/business/labels";
import { normalizeEmail } from "@/server/auth/validation";
import { memberCodeOf, pointsForCents, sanitizeLoyalty, type LoyaltySettings } from "./rules";

// Sparen bij een zaak. Punten worden automatisch verdiend (spel, rekening, toernooi) en aan de bar ingewisseld.
// Alleen spelers met een account sparen. Fouten bij het verdienen breken nooit het spel of de rekening.

const { businesses, users, loyaltyRewards: rewards, loyaltyLedger: ledger, gameSessions, gamePlayers, gameResults, gameHands, sessionParticipants, orders, tournamentEntries, auditLogs } = schema;
type Reason = (typeof ledger.$inferInsert)["reason"];

async function settingsFor(businessId: string): Promise<LoyaltySettings> {
  const [b] = await getDb().select({ settings: businesses.settings }).from(businesses).where(eq(businesses.id, businessId)).limit(1);
  return sanitizeLoyalty((b?.settings as { loyalty?: unknown } | null)?.loyalty);
}

/** Punten bijschrijven; dubbel verdienen voor dezelfde bron kan niet (unieke index). */
async function earn(businessId: string, userId: string, points: number, reason: Reason, refId: string) {
  if (points <= 0) return;
  try {
    await getDb().insert(ledger).values({ id: randomUUID(), businessId, userId, points, reason, refId });
  } catch (e) {
    const x = e as { code?: string; message?: string; cause?: { code?: string; message?: string } };
    if ([x.code, x.cause?.code, x.message, x.cause?.message].some((v) => v && (v.includes("ER_DUP_ENTRY") || v.includes("Duplicate entry")))) return;
    throw e;
  }
}
const safe = (label: string, fn: () => Promise<void>) => fn().catch((e) => console.error(`[loyalty] ${label}`, e));

/** Na een uitgespeeld spel: punten voor iedere speler met account, plus extra voor de winnaars. */
export function awardForGame(gameId: string) {
  return safe("game", async () => {
    const db = getDb();
    const [g] = await db.select().from(gameSessions).where(eq(gameSessions.id, gameId)).limit(1);
    if (!g || g.status !== "finished") return;
    const s = await settingsFor(g.businessId);
    if (!s.enabled) return;
    const hands = await db.select({ id: gameHands.id }).from(gameHands).where(eq(gameHands.gameSessionId, gameId));
    if (hands.length < s.minHands) return;
    const [res] = await db.select().from(gameResults).where(eq(gameResults.gameSessionId, gameId)).limit(1);
    const players = await db
      .select({ userId: sessionParticipants.userId, teamId: gamePlayers.teamId })
      .from(gamePlayers)
      .innerJoin(sessionParticipants, eq(sessionParticipants.id, gamePlayers.participantId))
      .where(eq(gamePlayers.gameSessionId, gameId));
    const since = new Date(Date.now() - 24 * 3600_000);
    for (const p of players) {
      if (!p.userId) continue;
      const today = await db
        .select({ id: ledger.id })
        .from(ledger)
        .where(and(eq(ledger.businessId, g.businessId), eq(ledger.userId, p.userId), eq(ledger.reason, "game"), gte(ledger.createdAt, since)));
      if (today.length >= s.maxGamesPerDay) continue;
      await earn(g.businessId, p.userId, s.pointsPerGame, "game", gameId);
      if (res?.winnerTeamId && res.winnerTeamId === p.teamId) await earn(g.businessId, p.userId, s.pointsPerWin, "win", gameId);
    }
  });
}

/** Na afrekenen: punten per euro voor elke besteller. */
export function awardForBill(businessId: string, billId: string) {
  return safe("bill", async () => {
    const s = await settingsFor(businessId);
    if (!s.enabled || !s.pointsPerEuro) return;
    const rows = await getDb().select({ userId: orders.userId, cents: orders.totalCents, status: orders.status }).from(orders).where(eq(orders.billId, billId));
    const per = new Map<string, number>();
    for (const r of rows) if (r.status !== "cancelled") per.set(r.userId, (per.get(r.userId) ?? 0) + r.cents);
    for (const [userId, cents] of per) await earn(businessId, userId, pointsForCents(cents, s.pointsPerEuro), "order", billId);
  });
}

/** Bij de start van een toernooi: punten voor wie zich met een account heeft ingeschreven. */
export function awardForTournament(businessId: string, tournamentId: string) {
  return safe("tournament", async () => {
    const s = await settingsFor(businessId);
    if (!s.enabled || !s.pointsPerTournament) return;
    const es = await getDb().select({ userId: tournamentEntries.userId }).from(tournamentEntries).where(and(eq(tournamentEntries.tournamentId, tournamentId), eq(tournamentEntries.status, "active")));
    for (const e of es) if (e.userId) await earn(businessId, e.userId, s.pointsPerTournament, "tournament", tournamentId);
  });
}

async function balance(businessId: string, userId: string) {
  const [r] = await getDb().select({ total: sum(ledger.points) }).from(ledger).where(and(eq(ledger.businessId, businessId), eq(ledger.userId, userId)));
  return Number(r?.total ?? 0);
}

// ── Voor de speler ─────────────────────────────────────────────────────

export async function getMyLoyalty(userId: string) {
  const db = getDb();
  const totals = await db
    .select({ businessId: ledger.businessId, name: businesses.name, points: sum(ledger.points) })
    .from(ledger)
    .innerJoin(businesses, eq(businesses.id, ledger.businessId))
    .where(eq(ledger.userId, userId))
    .groupBy(ledger.businessId, businesses.name);
  const ids = totals.map((t) => t.businessId);
  const rw = ids.length ? await db.select().from(rewards).where(and(inArray(rewards.businessId, ids), eq(rewards.active, true))) : [];
  const history = await db
    .select({ at: ledger.createdAt, points: ledger.points, reason: ledger.reason, note: ledger.note, business: businesses.name })
    .from(ledger)
    .innerJoin(businesses, eq(businesses.id, ledger.businessId))
    .where(eq(ledger.userId, userId))
    .orderBy(desc(ledger.createdAt))
    .limit(30);
  return {
    code: await memberCodeOf(userId),
    cards: totals
      .map((t) => ({
        businessId: t.businessId,
        business: t.name,
        points: Number(t.points ?? 0),
        rewards: rw.filter((r) => r.businessId === t.businessId).sort((a, b) => a.pointsCost - b.pointsCost).map((r) => ({ id: r.id, name: r.name, cost: r.pointsCost })),
      }))
      .sort((a, b) => b.points - a.points),
    history: history.map((h) => ({ ...h, at: h.at.toISOString() })),
  };
}

// ── Voor de zaak ───────────────────────────────────────────────────────

export async function getLoyaltyAdmin(userId: string, businessId: string) {
  const role = await requirePermission(userId, businessId, "loyalty.redeem");
  const db = getDb();
  const [b] = await db.select().from(businesses).where(eq(businesses.id, businessId)).limit(1);
  if (!b) throw new AccessDenied();
  const rw = await db.select().from(rewards).where(eq(rewards.businessId, businessId)).orderBy(rewards.pointsCost);
  const [stats] = await db
    .select({ members: sql<number>`count(distinct ${ledger.userId})`, issued: sql<number>`coalesce(sum(case when ${ledger.points} > 0 then ${ledger.points} else 0 end),0)`, redeemed: sql<number>`coalesce(sum(case when ${ledger.reason} = 'redeem' then -${ledger.points} else 0 end),0)` })
    .from(ledger)
    .where(eq(ledger.businessId, businessId));
  return {
    role,
    name: b.name,
    settings: sanitizeLoyalty((b.settings as { loyalty?: unknown } | null)?.loyalty),
    rewards: rw.map((r) => ({ id: r.id, name: r.name, cost: r.pointsCost, active: r.active })),
    stats: { members: Number(stats?.members ?? 0), issued: Number(stats?.issued ?? 0), redeemed: Number(stats?.redeemed ?? 0) },
  };
}

async function audit(businessId: string, actor: string, action: string, id: string, data?: Record<string, unknown>) {
  await getDb().insert(auditLogs).values({ id: randomUUID(), businessId, actorUserId: actor, action, entityType: "loyalty", entityId: id, data: data ?? null });
}

export async function saveLoyaltySettings(userId: string, businessId: string, raw: unknown) {
  await requirePermission(userId, businessId, "business.edit");
  const db = getDb();
  const [b] = await db.select({ settings: businesses.settings }).from(businesses).where(eq(businesses.id, businessId)).limit(1);
  const s = sanitizeLoyalty(raw);
  await db.update(businesses).set({ settings: { ...(b?.settings ?? {}), loyalty: s } }).where(eq(businesses.id, businessId));
  await audit(businessId, userId, "loyalty.settings", businessId, { ...s });
}

export async function saveReward(userId: string, businessId: string, input: { id?: string; name: string; cost: number }) {
  await requirePermission(userId, businessId, "business.edit");
  const name = cleanText(input.name, 80);
  if (!name) throw new InvalidInput("nameRequired");
  const cost = Math.round(Number(input.cost));
  if (!Number.isFinite(cost) || cost < 1 || cost > 100000) throw new InvalidInput("invalidPoints");
  const db = getDb();
  if (input.id) await db.update(rewards).set({ name, pointsCost: cost }).where(and(eq(rewards.id, input.id), eq(rewards.businessId, businessId)));
  else await db.insert(rewards).values({ id: randomUUID(), businessId, name, pointsCost: cost });
}

export async function setRewardActive(userId: string, businessId: string, id: string, active: boolean) {
  await requirePermission(userId, businessId, "business.edit");
  await getDb().update(rewards).set({ active }).where(and(eq(rewards.id, id), eq(rewards.businessId, businessId)));
}

/** Klant zoeken met de klantcode (8 tekens, uit de app van de klant) of het e-mailadres. */
export async function findCustomer(userId: string, businessId: string, query: string) {
  await requirePermission(userId, businessId, "loyalty.redeem");
  const q = query.trim();
  const db = getDb();
  let u: { id: string; name: string } | undefined;
  if (/^[0-9a-fA-F]{8}$/.test(q)) {
    [u] = await db
      .select({ id: users.id, name: users.displayName })
      .from(users)
      .where(and(isNull(users.deletedAt), sql`upper(left(sha2(concat('oqtime-member:', ${users.id}), 256), 8)) = ${q.toUpperCase()}`))
      .limit(1);
  } else if (q.includes("@")) {
    [u] = await db.select({ id: users.id, name: users.displayName }).from(users).where(and(isNull(users.deletedAt), eq(users.email, normalizeEmail(q)))).limit(1);
  }
  if (!u) return null;
  const history = await db
    .select({ at: ledger.createdAt, points: ledger.points, reason: ledger.reason, note: ledger.note })
    .from(ledger)
    .where(and(eq(ledger.businessId, businessId), eq(ledger.userId, u.id)))
    .orderBy(desc(ledger.createdAt))
    .limit(10);
  return { id: u.id, name: u.name, code: await memberCodeOf(u.id), points: await balance(businessId, u.id), history: history.map((h) => ({ ...h, at: h.at.toISOString() })) };
}

/** Beloning inwisselen aan de bar. Controleert het saldo binnen een vergrendeling (nooit onder nul). */
export async function redeemReward(userId: string, businessId: string, customerId: string, rewardId: string) {
  await requirePermission(userId, businessId, "loyalty.redeem");
  const db = getDb();
  const [r] = await db.select().from(rewards).where(and(eq(rewards.id, rewardId), eq(rewards.businessId, businessId), eq(rewards.active, true))).limit(1);
  if (!r) throw new InvalidInput("notFound");
  await db.transaction(async (tx) => {
    await tx.select({ id: users.id }).from(users).where(eq(users.id, customerId)).for("update");
    const [b] = await tx.select({ total: sum(ledger.points) }).from(ledger).where(and(eq(ledger.businessId, businessId), eq(ledger.userId, customerId)));
    if (Number(b?.total ?? 0) < r.pointsCost) throw new InvalidInput("notEnoughPoints");
    await tx.insert(ledger).values({ id: randomUUID(), businessId, userId: customerId, points: -r.pointsCost, reason: "redeem", refId: randomUUID(), note: r.name.slice(0, 120), createdBy: userId });
  });
  await audit(businessId, userId, "loyalty.redeem", customerId, { reward: r.name, cost: r.pointsCost });
}

/** Handmatige correctie (plus of min) met reden, bijv. een vergeten spel of een fout. */
export async function adjustPoints(userId: string, businessId: string, customerId: string, points: number, note: string) {
  await requirePermission(userId, businessId, "loyalty.redeem");
  const p = Math.round(Number(points));
  if (!Number.isFinite(p) || p === 0 || Math.abs(p) > 10000) throw new InvalidInput("invalidPoints");
  const reason = cleanText(note, 120);
  if (!reason) throw new InvalidInput("reasonRequired");
  const db = getDb();
  await db.transaction(async (tx) => {
    await tx.select({ id: users.id }).from(users).where(eq(users.id, customerId)).for("update");
    const [b] = await tx.select({ total: sum(ledger.points) }).from(ledger).where(and(eq(ledger.businessId, businessId), eq(ledger.userId, customerId)));
    if (Number(b?.total ?? 0) + p < 0) throw new InvalidInput("notEnoughPoints");
    await tx.insert(ledger).values({ id: randomUUID(), businessId, userId: customerId, points: p, reason: "adjust", refId: null, note: reason, createdBy: userId });
  });
  await audit(businessId, userId, "loyalty.adjust", customerId, { points: p, note: reason });
}
