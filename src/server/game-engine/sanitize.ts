import { okey101TeamsArena } from "./rulesets/okey101-teams-arena";
import type { ExtraPenaltyKind, FinishType, RuleSet101 } from "./types";

// Maakt van (mogelijk onvolledige of foute) invoer een geldige regelset.
// Gebruikt bij het opslaan van regels per zaak: alles wat ontbreekt of niet klopt, valt terug op de standaard.

const FINISH: FinishType[] = ["normal", "okey", "devam", "elden", "eldenOkey", "eldenDevam"];
const EXTRA: ExtraPenaltyKind[] = ["invalidOpening", "sideTileReturned", "playableTileDiscarded", "okeyDiscarded"];

function int(v: unknown, fallback: number, min: number, max: number): number {
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(n)));
}
const bool = (v: unknown, fallback: boolean) => (typeof v === "boolean" ? v : fallback);

export function sanitizeRuleSet101(raw: unknown, base: RuleSet101 = okey101TeamsArena): RuleSet101 {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<RuleSet101> & Record<string, unknown>;
  const fm = (r.finishMultipliers ?? {}) as Partial<Record<FinishType, unknown>>;
  const ep = (r.extraPenalties ?? {}) as Partial<Record<ExtraPenaltyKind, unknown>>;
  const out: RuleSet101 = {
    // Vaste opzet van 101 in teams: niet aanpasbaar via instellingen.
    id: base.id,
    version: base.version,
    name: typeof r.name === "string" && r.name.trim() ? r.name.trim().slice(0, 80) : base.name,
    teams: base.teams,
    playersPerTeam: base.playersPerTeam,
    tilesPerPlayer: base.tilesPerPlayer,
    tilesForStarter: base.tilesForStarter,
    openingMinimum: int(r.openingMinimum, base.openingMinimum, 0, 1000),
    pairsToOpen: int(r.pairsToOpen, base.pairsToOpen, 1, 20),
    unopenedPenalty: int(r.unopenedPenalty, base.unopenedPenalty, 0, 10000),
    okeyLeftPenalty: int(r.okeyLeftPenalty, base.okeyLeftPenalty, 0, 10000),
    pairsOpenerMultiplier: int(r.pairsOpenerMultiplier, base.pairsOpenerMultiplier, 1, 16),
    finishMultipliers: Object.fromEntries(FINISH.map((f) => [f, int(fm[f], base.finishMultipliers[f], 1, 64)])) as Record<FinishType, number>,
    finishBonusBase: int(r.finishBonusBase, base.finishBonusBase, 0, 10000),
    pairsFinisherBonusMultiplier: int(r.pairsFinisherBonusMultiplier, base.pairsFinisherBonusMultiplier, 1, 16),
    pairsFinisherMultipliesPenalties: bool(r.pairsFinisherMultipliesPenalties, base.pairsFinisherMultipliesPenalties),
    multiplyUnopenedPenalty: bool(r.multiplyUnopenedPenalty, base.multiplyUnopenedPenalty),
    clearFinisherPartner: bool(r.clearFinisherPartner, base.clearFinisherPartner),
    extraPenalties: Object.fromEntries(EXTRA.map((k) => [k, int(ep[k], base.extraPenalties[k], 0, 10000)])) as Record<ExtraPenaltyKind, number>,
    multiplyExtraPenalties: bool(r.multiplyExtraPenalties, base.multiplyExtraPenalties),
    clearExtraPenaltiesOfPartner: bool(r.clearExtraPenaltiesOfPartner, base.clearExtraPenaltiesOfPartner),
    allowTieExtraHand: bool(r.allowTieExtraHand, base.allowTieExtraHand),
    allowVoidHand: bool(r.allowVoidHand, base.allowVoidHand),
    handsPerMatch: int(r.handsPerMatch, base.handsPerMatch, 1, 50),
    matchesToWinSeries: int(r.matchesToWinSeries, base.matchesToWinSeries, 1, 10),
  };
  // Wijkt iets af van de standaard (naam niet meegeteld), dan heet de set "custom".
  const strip = (x: RuleSet101) => JSON.stringify({ ...x, id: "", name: "" });
  if (strip(out) !== strip(base)) out.id = "custom";
  return out;
}
