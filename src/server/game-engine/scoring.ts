import type {
  HandInput,
  HandResult,
  MatchResult,
  PlayerHandResult,
  RuleSet101,
  SeriesResult,
  TeamId,
} from "./types";

/** Fout in de invoer (bijv. verkeerd aantal spelers). De boodschap is bedoeld voor ontwikkelaars. */
export class GameInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GameInputError";
  }
}

function assertValidHand(rules: RuleSet101, hand: HandInput): void {
  const expected = rules.teams * rules.playersPerTeam;
  if (hand.players.length !== expected) {
    throw new GameInputError(`Verwacht ${expected} spelers, kreeg ${hand.players.length}.`);
  }
  const ids = new Set(hand.players.map((p) => p.playerId));
  if (ids.size !== hand.players.length) throw new GameInputError("Dubbele speler-id in de hand.");

  const perTeam = new Map<TeamId, number>();
  for (const p of hand.players) perTeam.set(p.teamId, (perTeam.get(p.teamId) ?? 0) + 1);
  if (perTeam.size !== rules.teams || [...perTeam.values()].some((n) => n !== rules.playersPerTeam)) {
    throw new GameInputError(`Verwacht ${rules.teams} teams van ${rules.playersPerTeam} spelers.`);
  }

  for (const p of hand.players) {
    if (!Number.isInteger(p.handSum) || p.handSum < 0) {
      throw new GameInputError(`Ongeldige som van stenen voor ${p.playerId}: ${p.handSum}.`);
    }
  }

  if (hand.voided) {
    if (!rules.allowVoidHand) throw new GameInputError("Handen niet meetellen staat uit in deze regels.");
    if (hand.finisherId !== null || hand.players.some((p) => p.state !== "closed")) {
      throw new GameInputError("Een hand mag alleen niet meetellen als niemand uitging en niemand heeft geopend.");
    }
  }

  if (hand.finisherId === null) {
    if (hand.finishType !== "normal") {
      throw new GameInputError("Zonder uitgaande speler kan de bitsoort alleen 'normal' zijn.");
    }
  } else {
    const finisher = hand.players.find((p) => p.playerId === hand.finisherId);
    if (!finisher) throw new GameInputError(`Uitgaande speler ${hand.finisherId} zit niet in deze hand.`);
    if (finisher.state === "closed") {
      throw new GameInputError("De uitgaande speler moet geopend hebben.");
    }
  }

  for (const e of hand.extraPenalties ?? []) {
    if (!ids.has(e.playerId)) throw new GameInputError(`Extra straf voor onbekende speler ${e.playerId}.`);
  }
}

/** Berekent de punten van één hand voor elke speler en elk team. */
export function scoreHand(rules: RuleSet101, hand: HandInput): HandResult {
  assertValidHand(rules, hand);

  if (hand.voided) {
    const players = hand.players.map((p) => ({ playerId: p.playerId, teamId: p.teamId, points: 0, breakdown: ["Hand telt niet mee: stapel op en niemand heeft geopend"] }));
    const teamTotals: Record<TeamId, number> = {};
    for (const p of players) teamTotals[p.teamId] = 0;
    return { players, teamTotals };
  }

  const finisher = hand.finisherId ? hand.players.find((p) => p.playerId === hand.finisherId)! : null;
  const finishMultiplier = finisher ? rules.finishMultipliers[hand.finishType] : 1;
  const finisherOpenedPairs = finisher?.state === "pairs";
  const penaltyMultiplier =
    finishMultiplier *
    (finisherOpenedPairs && rules.pairsFinisherMultipliesPenalties ? rules.pairsFinisherBonusMultiplier : 1);

  const players: PlayerHandResult[] = hand.players.map((p) => {
    const breakdown: string[] = [];
    const isFinisher = finisher?.playerId === p.playerId;
    const isFinisherPartner = !!finisher && !isFinisher && finisher.teamId === p.teamId;
    let points = 0;

    if (isFinisher) {
      const bonus =
        rules.finishBonusBase * finishMultiplier * (finisherOpenedPairs ? rules.pairsFinisherBonusMultiplier : 1);
      points = -bonus;
      breakdown.push(`Uitgegaan (${hand.finishType}${finisherOpenedPairs ? ", met paren" : ""}): −${bonus}`);
    } else if (isFinisherPartner && rules.clearFinisherPartner) {
      breakdown.push("Teamgenoot ging uit: strafpunten gewist (0)");
    } else {
      let base: number;
      if (p.state === "closed") {
        base = rules.unopenedPenalty;
        breakdown.push(`Niet geopend: ${base}`);
      } else {
        base = p.handSum;
        breakdown.push(`Stenen in de hand: ${base}`);
      }
      if (p.okeyLeft) {
        base += rules.okeyLeftPenalty;
        breakdown.push(`Okey in de hand: +${rules.okeyLeftPenalty}`);
      }
      if (p.state === "pairs") {
        base *= rules.pairsOpenerMultiplier;
        breakdown.push(`Met paren geopend: ×${rules.pairsOpenerMultiplier}`);
      }
      const applyMultiplier = p.state !== "closed" || rules.multiplyUnopenedPenalty;
      if (applyMultiplier && penaltyMultiplier !== 1) {
        base *= penaltyMultiplier;
        breakdown.push(`Bitsoort ${hand.finishType}: ×${penaltyMultiplier}`);
      }
      points = base;
    }

    for (const e of (hand.extraPenalties ?? []).filter((x) => x.playerId === p.playerId)) {
      if (isFinisherPartner && rules.clearFinisherPartner && rules.clearExtraPenaltiesOfPartner) {
        breakdown.push(`Extra straf (${e.kind}) gewist`);
        continue;
      }
      let extra = rules.extraPenalties[e.kind];
      if (rules.multiplyExtraPenalties && !isFinisher) extra *= penaltyMultiplier;
      points += extra;
      breakdown.push(`Extra straf (${e.kind}): +${extra}`);
    }

    return { playerId: p.playerId, teamId: p.teamId, points, breakdown };
  });

  const teamTotals: Record<TeamId, number> = {};
  for (const r of players) teamTotals[r.teamId] = (teamTotals[r.teamId] ?? 0) + r.points;
  return { players, teamTotals };
}

/** Telt de handen van één wedstrijd op en bepaalt de winnaar (laagste score) na alle handen. */
const isTied = (totals: Record<TeamId, number>) => {
  const sorted = Object.values(totals).sort((a, b) => a - b);
  return sorted.length > 1 && sorted[0] === sorted[1];
};

/**
 * Telt de handen van één wedstrijd op en bepaalt de winnaar (laagste score) na alle handen.
 * Handen die niet meetellen (voided) tellen niet mee voor het aantal handen.
 * Staat het gelijk na alle handen, dan mag (als de regels het toestaan) een extra hand volgen.
 */
export function scoreMatch(rules: RuleSet101, hands: HandInput[]): MatchResult {
  const results: HandResult[] = [];
  const teamTotals: Record<TeamId, number> = {};
  let counted = 0;
  for (const h of hands) {
    if (!h.voided && counted >= rules.handsPerMatch) {
      // Na alle handen mag er alleen nog een hand bij als het gelijk staat en extra handen zijn toegestaan.
      if (!rules.allowTieExtraHand || !isTied(teamTotals)) {
        throw new GameInputError(`Een wedstrijd heeft ${rules.handsPerMatch} handen; een extra hand mag alleen bij een gelijke stand.`);
      }
    }
    const r = scoreHand(rules, h);
    results.push(r);
    for (const [team, pts] of Object.entries(r.teamTotals)) teamTotals[team] = (teamTotals[team] ?? 0) + pts;
    if (!h.voided) counted++;
  }
  const complete = counted >= rules.handsPerMatch;
  let winnerTeamId: TeamId | null = null;
  let draw = false;
  if (complete) {
    if (isTied(teamTotals)) draw = true;
    else winnerTeamId = Object.entries(teamTotals).sort((a, b) => a[1] - b[1])[0][0];
  }
  return {
    hands: results,
    teamTotals,
    handsPlayed: Math.min(counted, rules.handsPerMatch),
    extraHands: Math.max(0, counted - rules.handsPerMatch),
    complete,
    winnerTeamId,
    draw,
    canPlayExtraHand: draw && rules.allowTieExtraHand,
  };
}

/** Bepaalt de stand van een serie wedstrijden (standaard: wie er 2 van 3 wint). */
export function scoreSeries(rules: RuleSet101, matches: MatchResult[], teamIds: TeamId[]): SeriesResult {
  const matchWins: Record<TeamId, number> = Object.fromEntries(teamIds.map((t) => [t, 0]));
  for (const m of matches) {
    if (m.winnerTeamId) matchWins[m.winnerTeamId] = (matchWins[m.winnerTeamId] ?? 0) + 1;
  }
  const winner = Object.entries(matchWins).find(([, wins]) => wins >= rules.matchesToWinSeries);
  return { matchWins, complete: !!winner, winnerTeamId: winner ? winner[0] : null };
}
