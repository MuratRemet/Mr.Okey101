import type { RuleSet101 } from "./types";

// Spelvorm aan tafel: 2 tegen 2 (teams) of ieder voor zich (solo).
export type GameMode = "teams" | "solo";

export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 4;

/** Welke spelvormen kunnen met dit aantal spelers? 3 spelers: alleen solo. 4 spelers: teams of solo. */
export function allowedModes(players: number): GameMode[] {
  if (players === 4) return ["teams", "solo"];
  if (players === 3) return ["solo"];
  return [];
}

/**
 * Past een regelset aan op het aantal spelers en de spelvorm.
 * Teams: 2 teams van 2. Solo: elke speler is zijn eigen "team" (geen teamgenoot, dus niets wordt gewist).
 * Alle puntwaarden en keuzes blijven hetzelfde.
 */
export function rulesForPlayers(base: RuleSet101, mode: GameMode, players: number): RuleSet101 {
  if (!allowedModes(players).includes(mode)) throw new Error(`Spelvorm ${mode} kan niet met ${players} spelers.`);
  return mode === "teams" ? { ...base, teams: 2, playersPerTeam: 2 } : { ...base, teams: players, playersPerTeam: 1 };
}

/** Team-id's per stoel. Teams: stoel 1 en 3 = A, 2 en 4 = B (teamgenoten tegenover elkaar). Solo: P1, P2, … */
export function teamIdsForSeats(mode: GameMode, players: number): string[] {
  return Array.from({ length: players }, (_, i) => (mode === "teams" ? (i % 2 === 0 ? "A" : "B") : `P${i + 1}`));
}
