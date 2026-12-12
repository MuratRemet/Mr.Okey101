// OQTime Game Engine: publieke ingang. Importeer altijd via "@/server/game-engine".
export * from "./types";
export { scoreHand, scoreMatch, scoreSeries, GameInputError } from "./scoring";
export { okey101TeamsArena } from "./rulesets/okey101-teams-arena";
export { sanitizeRuleSet101 } from "./sanitize";
export { allowedModes, rulesForPlayers, teamIdsForSeats, MIN_PLAYERS, MAX_PLAYERS, type GameMode } from "./players";

import { okey101TeamsArena } from "./rulesets/okey101-teams-arena";
import type { RuleSet101 } from "./types";

/** Alle beschikbare regelsets, op id. Nieuwe varianten (klassiek Okey, lokale regels) komen hier bij. */
export const ruleSets: Record<string, RuleSet101> = {
  [okey101TeamsArena.id]: okey101TeamsArena,
};
export { analyzeHand, countPairs, COLORS, type Tile, type TileColor, type Meld, type HandAnalysis } from "./tiles";
