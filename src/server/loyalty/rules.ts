// Spaarprogramma: instellingen en rekenregels. Alles per zaak instelbaar en achteraf aan te passen.

export interface LoyaltySettings {
  enabled: boolean;
  /** Punten voor elk uitgespeeld spel aan tafel (alleen spelers met een account). */
  pointsPerGame: number;
  /** Extra punten voor de winnaars van een spel. */
  pointsPerWin: number;
  /** Punten per hele euro op een afgerekende bestelling. */
  pointsPerEuro: number;
  /** Punten voor meedoen aan een toernooi (bij de start). */
  pointsPerTournament: number;
  /** Een spel telt pas mee vanaf zoveel handen (tegen snel punten 'farmen'). */
  minHands: number;
  /** Maximaal zoveel spellen per speler per dag leveren punten op. */
  maxGamesPerDay: number;
}

export const LOYALTY_DEFAULTS: LoyaltySettings = {
  enabled: false,
  pointsPerGame: 10,
  pointsPerWin: 5,
  pointsPerEuro: 1,
  pointsPerTournament: 20,
  minHands: 3,
  maxGamesPerDay: 3,
};

const clamp = (v: unknown, min: number, max: number, d: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : d;
};

export function sanitizeLoyalty(raw: unknown): LoyaltySettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<Record<keyof LoyaltySettings, unknown>>;
  const d = LOYALTY_DEFAULTS;
  return {
    enabled: r.enabled === true,
    pointsPerGame: clamp(r.pointsPerGame, 0, 1000, d.pointsPerGame),
    pointsPerWin: clamp(r.pointsPerWin, 0, 1000, d.pointsPerWin),
    pointsPerEuro: clamp(r.pointsPerEuro, 0, 100, d.pointsPerEuro),
    pointsPerTournament: clamp(r.pointsPerTournament, 0, 1000, d.pointsPerTournament),
    minHands: clamp(r.minHands, 1, 20, d.minHands),
    maxGamesPerDay: clamp(r.maxGamesPerDay, 1, 50, d.maxGamesPerDay),
  };
}

/** Punten voor een rekening: per hele euro (centen naar beneden afgerond). */
export const pointsForCents = (cents: number, perEuro: number) => Math.max(0, Math.floor(cents / 100) * perEuro);

/** Korte, niet te raden klantcode (8 tekens) om aan de bar te laten zien. Afgeleid van de account-id. */
export async function memberCodeOf(userId: string): Promise<string> {
  const { createHash } = await import("node:crypto");
  return createHash("sha256").update(`oqtime-member:${userId}`).digest("hex").slice(0, 8).toUpperCase();
}
