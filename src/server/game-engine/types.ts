// Gedeelde typen voor de OQTime Game Engine.
// De engine rekent alleen: hij slaat niets op en kent geen database.

export type PlayerId = string;
export type TeamId = string;

/** Hoe een speler in deze hand heeft geopend. */
export type OpeningState =
  | "opened" // seri/groepen geopend (seri açtı)
  | "pairs" // met paren geopend (çift açtı)
  | "closed"; // niet geopend (hiç açmadı)

/** Hoe de hand eindigde. Namen volgen de Turkse termen uit de regels. */
export type FinishType =
  | "normal" // normal bitiş
  | "okey" // okey ile bitiş / okey atıldı
  | "devam" // devam atıldı
  | "elden" // elden bitme
  | "eldenOkey" // elden okey
  | "eldenDevam"; // elden devam

/** Soorten extra straffen tijdens een hand. */
export type ExtraPenaltyKind =
  | "invalidOpening" // yanlış açma / geçersiz per
  | "sideTileReturned" // yandan taş alıp geri bırakma
  | "playableTileDiscarded" // işlek taş atma
  | "okeyDiscarded"; // okey atma

/** Een volledige, configureerbare regelset. Aanpassen = waarden wijzigen, geen code. */
export interface RuleSet101 {
  id: string;
  version: number;
  name: string;
  /** Spelers per team en aantal teams. */
  teams: number;
  playersPerTeam: number;
  tilesPerPlayer: number;
  tilesForStarter: number;
  /** Minimale punten om met series/groepen te openen. */
  openingMinimum: number;
  /** Minimaal aantal paren om met paren te openen. */
  pairsToOpen: number;
  /** Strafpunten voor een speler die niet heeft geopend. */
  unopenedPenalty: number;
  /** Extra strafpunten als de okey nog in de hand zit. */
  okeyLeftPenalty: number;
  /** Vermenigvuldiger voor een speler die met paren heeft geopend. */
  pairsOpenerMultiplier: number;
  /** Vermenigvuldiger per bitsoort (geldt voor de strafpunten van de anderen en voor de bonus). */
  finishMultipliers: Record<FinishType, number>;
  /** Basisbonus voor de speler die uitgaat (wordt negatief geteld). */
  finishBonusBase: number;
  /** Bonus extra vermenigvuldigen als de uitgaande speler met paren had geopend (çiftten bitiş). */
  pairsFinisherBonusMultiplier: number;
  /** Strafpunten van de tegenstanders ook vermenigvuldigen als de uitgaande speler met paren had geopend. Open vraag 2. */
  pairsFinisherMultipliesPenalties: boolean;
  /** Vermenigvuldiger ook toepassen op de vaste straf voor niet openen. Open vraag 1. */
  multiplyUnopenedPenalty: boolean;
  /** Strafpunten van de teamgenoot van de uitgaande speler wissen. */
  clearFinisherPartner: boolean;
  /** Puntwaarde van elke extra straf. */
  extraPenalties: Record<ExtraPenaltyKind, number>;
  /** Extra straffen ook vermenigvuldigen met de bitsoort. Open vraag 3. */
  multiplyExtraPenalties: boolean;
  /** Extra straffen wissen als de teamgenoot uitgaat. Open vraag 3. */
  clearExtraPenaltiesOfPartner: boolean;
  /** Bij gelijke stand na alle handen: mogen de spelers een extra hand spelen? (anders blijft het gelijkspel) */
  allowTieExtraHand: boolean;
  /** Stapel op en niemand heeft geopend: mag de hand dan niet meetellen? */
  allowVoidHand: boolean;
  /** Handen per wedstrijd en wedstrijden nodig om de serie te winnen (best of 2n-1). */
  handsPerMatch: number;
  matchesToWinSeries: number;
}

export interface PlayerHandInput {
  playerId: PlayerId;
  teamId: TeamId;
  state: OpeningState;
  /** Som van de stenen die nog in de hand zitten. Genegeerd bij "closed". */
  handSum: number;
  /** Zit de okey nog in de hand? */
  okeyLeft: boolean;
}

export interface ExtraPenaltyInput {
  playerId: PlayerId;
  kind: ExtraPenaltyKind;
}

export interface HandInput {
  players: PlayerHandInput[];
  /** De speler die uitging, of null als niemand uitging (stapel op). */
  finisherId: PlayerId | null;
  finishType: FinishType;
  extraPenalties?: ExtraPenaltyInput[];
  /** Hand telt niet mee (alleen als de stapel op is en niemand heeft geopend). */
  voided?: boolean;
}

export interface PlayerHandResult {
  playerId: PlayerId;
  teamId: TeamId;
  /** Strafpunten (positief) of bonus (negatief) voor deze hand, inclusief extra straffen. */
  points: number;
  /** Uitleg in stappen, voor het scorebord en voor controle. */
  breakdown: string[];
}

export interface HandResult {
  players: PlayerHandResult[];
  teamTotals: Record<TeamId, number>;
}

export interface MatchResult {
  hands: HandResult[];
  teamTotals: Record<TeamId, number>;
  /** Handen die meetellen (zonder handen die niet meetellen). */
  handsPlayed: number;
  /** Gespeelde extra handen na een gelijke stand. */
  extraHands: number;
  /** Gelijkspel na alle handen en de regels staan een extra hand toe. */
  canPlayExtraHand: boolean;
  complete: boolean;
  /** Team met de laagste score na alle handen; null bij gelijkspel of als de wedstrijd nog loopt. */
  winnerTeamId: TeamId | null;
  draw: boolean;
}

export interface SeriesResult {
  matchWins: Record<TeamId, number>;
  complete: boolean;
  winnerTeamId: TeamId | null;
}
