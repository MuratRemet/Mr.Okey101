import { okey101TeamsArena, type HandInput, type RuleSet101 } from "@/server/game-engine";

// Demo-opslag in de browser (localStorage). Wordt in Fase 1 vervangen door de database.
export const STORAGE_KEY = "oqtime_scoreboard_v1";

export const PLAYER_IDS = ["p1", "p2", "p3", "p4"] as const;
export type PlayerSlot = (typeof PLAYER_IDS)[number];
export const TEAM_OF: Record<PlayerSlot, "A" | "B"> = { p1: "A", p2: "A", p3: "B", p4: "B" };

export interface ScoreboardState {
  v: 1;
  teamNames: { A: string; B: string };
  playerNames: Record<PlayerSlot, string>;
  rules: RuleSet101;
  /** Alle wedstrijden van dit spel; de laatste is de huidige. */
  matches: HandInput[][];
}

export function standardRules(): RuleSet101 {
  return structuredClone(okey101TeamsArena);
}

export function newState(teamA: string, teamB: string, playerLabel: string): ScoreboardState {
  return {
    v: 1,
    teamNames: { A: teamA, B: teamB },
    playerNames: { p1: `${playerLabel} 1`, p2: `${playerLabel} 2`, p3: `${playerLabel} 3`, p4: `${playerLabel} 4` },
    rules: standardRules(),
    matches: [[]],
  };
}

export function loadState(): ScoreboardState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ScoreboardState;
    if (parsed?.v !== 1 || !Array.isArray(parsed.matches)) return null;
    // Nieuwe regelvelden uit latere versies aanvullen met de standaard.
    parsed.rules = { ...standardRules(), ...parsed.rules };
    return parsed;
  } catch {
    return null;
  }
}

export function saveState(state: ScoreboardState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Opslag vol of geblokkeerd: het scorebord werkt door, alleen zonder bewaren.
  }
}

export function isStandardRules(rules: RuleSet101): boolean {
  return JSON.stringify(rules) === JSON.stringify(standardRules());
}
