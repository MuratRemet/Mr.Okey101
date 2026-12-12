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
  pairsFinisherMultipliesPenalties: true, // Bevestigd door Murat (12-12-2026): uit met paren → bonus ×2 én straf anderen ×2
  multiplyUnopenedPenalty: true, // Bevestigd door Murat: niet geopend wordt ook vermenigvuldigd (okey-uitgang → 404)
  clearFinisherPartner: true,
  extraPenalties: {
    invalidOpening: 101,
    sideTileReturned: 101,
    playableTileDiscarded: 101,
    okeyDiscarded: 101,
  },
  multiplyExtraPenalties: false, // Bevestigd door Murat
  clearExtraPenaltiesOfPartner: false, // Bevestigd door Murat
  allowTieExtraHand: true, // Murat: gelijkspel mag, maar spelers kunnen ook een extra hand spelen
  allowVoidHand: true, // Murat: stapel op en niemand geopend → je mag de hand niet meetellen
  handsPerMatch: 11,
  matchesToWinSeries: 2,
};
