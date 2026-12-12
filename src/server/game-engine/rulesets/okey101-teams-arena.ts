import type { RuleSet101 } from "../types";

/**
 * 101 Okey in teams, volgens de toernooiregels uit het 101 Arena-prototype (branch archief-101-arena-prototype).
 * Uitleg in het Nederlands: docs/SPELREGELS_101.md.
 * Waarden met "Open vraag" wachten op bevestiging door Murat.
 */
export const okey101TeamsArena: RuleSet101 = {
  id: "okey101-teams-arena",
  version: 1,
  name: "101 Okey – teams (101 Arena)",
  teams: 2,
  playersPerTeam: 2,
  tilesPerPlayer: 21,
  tilesForStarter: 22,
  openingMinimum: 101,
  pairsToOpen: 5,
  unopenedPenalty: 202,
  okeyLeftPenalty: 101,
  pairsOpenerMultiplier: 2,
  finishMultipliers: {
    normal: 1,
    okey: 2,
    devam: 4,
    elden: 2,
    eldenOkey: 4,
    eldenDevam: 8,
  },
  finishBonusBase: 101,
  pairsFinisherBonusMultiplier: 2,
  pairsFinisherMultipliesPenalties: false, // Open vraag 2
  multiplyUnopenedPenalty: true, // Open vraag 1 (zoals de strafcalculator in het prototype)
  clearFinisherPartner: true,
  extraPenalties: {
    invalidOpening: 101,
    sideTileReturned: 101,
    playableTileDiscarded: 101,
    okeyDiscarded: 101,
  },
  multiplyExtraPenalties: false, // Open vraag 3
  clearExtraPenaltiesOfPartner: false, // Open vraag 3
  handsPerMatch: 11,
  matchesToWinSeries: 2,
};
