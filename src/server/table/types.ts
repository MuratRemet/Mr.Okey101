// Wat de tafelapp van de server krijgt. Per kijker verschillend: alleen de host ziet openstaande verzoeken.
import type { FinishType, HandInput, HandResult, RuleSet101 } from "@/server/game-engine/types";

export type ParticipantStatus = "pending" | "accepted" | "rejected" | "left";

export interface TableState {
  serverTime: string;
  table: { label: string; business: string; location: string; blocked: boolean; active: boolean };
  me: {
    loggedIn: boolean;
    accountName: string | null;
    participantId: string | null;
    status: ParticipantStatus | null;
    isHost: boolean;
  };
  session: null | {
    status: "waiting" | "playing";
    minPlayers: number;
    maxPlayers: number;
    participants: { id: string; name: string; status: ParticipantStatus; isHost: boolean; isMe: boolean; guest: boolean }[];
  };
  game: null | {
    rules: RuleSet101;
    mode: "teams" | "solo";
    /** Teams ("A", "B") of, bij ieder voor zich, één id per speler ("P1"…). */
    teamIds: string[];
    players: { id: string; name: string; team: string; seat: number }[];
    hands: {
      id: string;
      matchNo: number;
      handNo: number;
      input: HandInput;
      result: HandResult;
      revision: number;
      enteredBy: string;
      confirmedBy: string | null;
      enteredByMe: boolean;
    }[];
    currentMatch: number;
    handsInCurrentMatch: number;
    matchTotals: Record<string, number>;
    matchComplete: boolean;
    matchWinner: string | null;
    /** Gelijke stand na alle handen. */
    matchDraw: boolean;
    /** Bij gelijkspel mag nog een extra hand (regels staan het toe en de serie is niet beslist). */
    canPlayExtraHand: boolean;
    /** Gespeelde extra handen in de huidige wedstrijd. */
    extraHands: number;
    seriesWins: Record<string, number>;
    seriesComplete: boolean;
    seriesWinner: string | null;
    /** Moet elke hand door een medespeler bevestigd worden voordat de volgende kan? (instelling van de zaak) */
    confirmationRequired: boolean;
    /** "host": alleen de host voert handen in; de anderen kijken live mee. */
    scoreEntry: "everyone" | "host";
    hostName: string | null;
    /** Host al een paar minuten niet gezien: een andere speler mag de hostrol overnemen. */
    hostAway: boolean;
    /** Rekenhulp en camera tijdens het spel (instelling van de zaak; camera alleen als herkenning is ingesteld). */
    calculator: boolean;
    camera: boolean;
  };
  takeover: null | { status: "open" | "still_playing"; respondBy: string; mine: boolean; canClaim: boolean; requesterName: string };
  canRequestTakeover: boolean;
  takeoverBlocked: null | "recentActivity" | "cooldown";
}

export interface HandSubmission {
  handId?: string | null;
  revision?: number | null;
  finisherId: string | null;
  finishType: FinishType;
  players: { playerId: string; state: "opened" | "pairs" | "closed"; handSum: number; okeyLeft: boolean }[];
  extraPenalties: { playerId: string; kind: "invalidOpening" | "sideTileReturned" | "playableTileDiscarded" | "okeyDiscarded" }[];
  /** Hand niet meetellen (stapel op, niemand geopend). */
  voided?: boolean;
  /** Bij gelijkspel: deze hand is een extra hand in dezelfde wedstrijd (anders begint een nieuwe wedstrijd). */
  extraHand?: boolean;
}
