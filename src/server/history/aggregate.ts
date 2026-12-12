// Rekenwerk voor statistieken. Puur: geen database, dus makkelijk te testen.

export interface SessionRow {
  id: string;
  tableId: string;
  startedAt: Date | null;
  endedAt: Date | null;
  createdAt: Date;
  /** Laatste activiteit: gebruikt als einde als een sessie zonder eindtijd is afgesloten. */
  lastActivityAt?: Date | null;
}
export interface GameRow {
  id: string;
  tableSessionId: string;
  status: "active" | "finished" | "abandoned";
  hands: number;
}
export interface ParticipantRow {
  tableSessionId: string;
  userId: string | null;
  status: string;
}

export interface TableStats {
  tableId: string;
  sessions: number;
  games: number;
  hands: number;
  minutes: number;
}

export interface BusinessStats {
  sessions: number;
  games: number;
  finishedGames: number;
  hands: number;
  /** Gemiddelde speelduur per tafelsessie in minuten (alleen afgeronde sessies met start en einde). */
  avgMinutes: number;
  totalMinutes: number;
  accountPlayers: number;
  guestPlayers: number;
  perTable: TableStats[];
  /** Aantal gestarte sessies per uur (0–23) en per weekdag (0 = maandag), in de tijdzone van de zaak. */
  byHour: number[];
  byWeekday: number[];
}

const MAX_SESSION_MINUTES = 12 * 60; // een vergeten sessie telt niet als 3 dagen spelen

function minutesOf(s: SessionRow): number {
  const end = s.endedAt ?? s.lastActivityAt ?? null;
  if (!s.startedAt || !end) return 0;
  const m = (end.getTime() - s.startedAt.getTime()) / 60_000;
  return m > 0 ? Math.min(m, MAX_SESSION_MINUTES) : 0;
}

/** Uur (0–23) en weekdag (0 = maandag) van een tijdstip in een tijdzone. */
export function localHourAndDay(d: Date, timeZone: string): { hour: number; weekday: number } {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", hourCycle: "h23", weekday: "short" }).formatToParts(d);
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? 0) % 24;
  const wd = parts.find((p) => p.type === "weekday")?.value ?? "Mon";
  return { hour, weekday: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(wd) };
}

export function buildBusinessStats(sessions: SessionRow[], games: GameRow[], participants: ParticipantRow[], timeZone: string): BusinessStats {
  // Alleen sessies waarin echt gespeeld is (er is een spel gestart) tellen mee.
  const played = new Set(games.map((g) => g.tableSessionId));
  const real = sessions.filter((s) => played.has(s.id));
  const byHour = Array<number>(24).fill(0);
  const byWeekday = Array<number>(7).fill(0);
  const perTable = new Map<string, TableStats>();
  let totalMinutes = 0;
  let timed = 0;
  for (const s of real) {
    const { hour, weekday } = localHourAndDay(s.startedAt ?? s.createdAt, timeZone);
    byHour[hour]++;
    if (weekday >= 0) byWeekday[weekday]++;
    const m = minutesOf(s);
    if (m > 0) {
      totalMinutes += m;
      timed++;
    }
    const t = perTable.get(s.tableId) ?? { tableId: s.tableId, sessions: 0, games: 0, hands: 0, minutes: 0 };
    t.sessions++;
    t.minutes += m;
    perTable.set(s.tableId, t);
  }
  const tableOfSession = new Map(real.map((s) => [s.id, s.tableId]));
  for (const g of games) {
    const t = perTable.get(tableOfSession.get(g.tableSessionId) ?? "");
    if (t) {
      t.games++;
      t.hands += g.hands;
    }
  }
  const accepted = participants.filter((p) => p.status === "accepted" || p.status === "left").filter((p) => played.has(p.tableSessionId));
  const accounts = new Set(accepted.filter((p) => p.userId).map((p) => p.userId));
  return {
    sessions: real.length,
    games: games.length,
    finishedGames: games.filter((g) => g.status === "finished").length,
    hands: games.reduce((n, g) => n + g.hands, 0),
    avgMinutes: timed ? Math.round(totalMinutes / timed) : 0,
    totalMinutes: Math.round(totalMinutes),
    accountPlayers: accounts.size,
    guestPlayers: accepted.filter((p) => !p.userId).length,
    perTable: [...perTable.values()].map((t) => ({ ...t, minutes: Math.round(t.minutes) })).sort((a, b) => b.sessions - a.sessions),
    byHour,
    byWeekday,
  };
}

export interface MyGameSummary {
  status: "active" | "finished" | "abandoned";
  myTeam: string;
  winnerTeamId: string | null;
  hasResult: boolean;
  /** Hoe vaak ging ik zelf uit, en hoe vaak met de okey. */
  myFinishes: number;
  myOkeyFinishes: number;
  hands: number;
}

export interface PersonalStats {
  games: number;
  won: number;
  lost: number;
  draws: number;
  winRate: number; // procent, afgerond
  hands: number;
  finishes: number;
  okeyFinishes: number;
}

export function buildPersonalStats(games: MyGameSummary[]): PersonalStats {
  const done = games.filter((g) => g.status !== "active" && g.hasResult);
  const won = done.filter((g) => g.winnerTeamId === g.myTeam).length;
  const draws = done.filter((g) => g.winnerTeamId === null).length;
  const lost = done.length - won - draws;
  return {
    games: done.length,
    won,
    lost,
    draws,
    winRate: done.length ? Math.round((won / done.length) * 100) : 0,
    hands: games.reduce((n, g) => n + g.hands, 0),
    finishes: games.reduce((n, g) => n + g.myFinishes, 0),
    okeyFinishes: games.reduce((n, g) => n + g.myOkeyFinishes, 0),
  };
}
