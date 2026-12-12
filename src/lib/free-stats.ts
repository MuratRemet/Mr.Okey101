// Statistieken voor het vrije scorebord (MP2 §13–15). Puur rekenwerk, dus testbaar.

export interface FreeGameRecord {
  id: string;
  mode: "solo" | "pairs";
  players: { name: string; color: string }[];
  teams: [string, string];
  rounds: (number | null)[][];
  lowestWins: boolean;
  startedAt: string;
  finishedAt: string;
}

export const teamOf = (i: number) => (i % 2 === 0 ? 0 : 1);

export function result(g: Pick<FreeGameRecord, "mode" | "players" | "rounds" | "lowestWins">) {
  const perPlayer = g.players.map((_, p) => g.rounds.reduce((s, r) => s + (r[p] ?? 0), 0));
  const perTeam = g.mode === "pairs" ? [0, 1].map((t) => perPlayer.reduce((s, v, p) => s + (teamOf(p) === t ? v : 0), 0)) : [];
  const sides = g.mode === "pairs" ? perTeam : perPlayer;
  const best = sides.length ? (g.lowestWins ? Math.min(...sides) : Math.max(...sides)) : 0;
  const winners = sides.map((v, i) => (v === best ? i : -1)).filter((i) => i >= 0);
  const draw = winners.length > 1;
  /** Heeft speler p gewonnen (bij paren: zijn team)? */
  const won = (p: number) => !draw && winners.includes(g.mode === "pairs" ? teamOf(p) : p);
  return { perPlayer, perTeam, winners, draw, won };
}

export interface PlayerStats {
  name: string;
  games: number;
  wins: number;
  losses: number;
  draws: number;
  winRate: number;
  avgScore: number;
  best: number | null;
  rounds: number;
  lastPlayed: string | null;
}

const key = (n: string) => n.trim().toLowerCase();

/** Per speler (op naam, hoofdletterongevoelig). Beste resultaat = laagste bij 'laagste wint', anders hoogste. */
export function playerStats(history: FreeGameRecord[]): PlayerStats[] {
  const map = new Map<string, PlayerStats>();
  for (const g of history) {
    const r = result(g);
    g.players.forEach((p, i) => {
      const k = key(p.name);
      const s = map.get(k) ?? { name: p.name.trim(), games: 0, wins: 0, losses: 0, draws: 0, winRate: 0, avgScore: 0, best: null, rounds: 0, lastPlayed: null };
      s.games++;
      if (r.draw) s.draws++;
      else if (r.won(i)) s.wins++;
      else s.losses++;
      s.avgScore += r.perPlayer[i];
      const better = s.best === null || (g.lowestWins ? r.perPlayer[i] < s.best : r.perPlayer[i] > s.best);
      if (better) s.best = r.perPlayer[i];
      s.rounds += g.rounds.length;
      if (!s.lastPlayed || g.finishedAt > s.lastPlayed) s.lastPlayed = g.finishedAt;
      map.set(k, s);
    });
  }
  return [...map.values()]
    .map((s) => ({ ...s, avgScore: Math.round(s.avgScore / Math.max(1, s.games)), winRate: s.games ? Math.round((s.wins / s.games) * 100) : 0 }))
    .sort((a, b) => b.wins - a.wins || b.winRate - a.winRate || a.name.localeCompare(b.name));
}

/** Onderlinge resultaten: hoe vaak won A van B als ze in hetzelfde spel zaten (en niet in hetzelfde team). */
export function headToHead(history: FreeGameRecord[], a: string, b: string) {
  let aWins = 0, bWins = 0, games = 0;
  for (const g of history) {
    const ia = g.players.findIndex((p) => key(p.name) === key(a));
    const ib = g.players.findIndex((p) => key(p.name) === key(b));
    if (ia < 0 || ib < 0) continue;
    if (g.mode === "pairs" && teamOf(ia) === teamOf(ib)) continue;
    games++;
    const r = result(g);
    if (r.won(ia)) aWins++;
    else if (r.won(ib)) bWins++;
  }
  return { games, aWins, bWins };
}

/** Spellen per periode (week/maand/jaar), voor het overzicht. */
export function perPeriod(history: FreeGameRecord[], period: "week" | "month" | "year") {
  const out = new Map<string, number>();
  for (const g of history) {
    const d = new Date(g.finishedAt);
    let k: string;
    if (period === "year") k = String(d.getFullYear());
    else if (period === "month") k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    else {
      const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
      const day = t.getUTCDay() || 7;
      t.setUTCDate(t.getUTCDate() + 4 - day);
      const y = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
      k = `${t.getUTCFullYear()}-W${String(Math.ceil(((t.getTime() - y.getTime()) / 86400000 + 1) / 7)).padStart(2, "0")}`;
    }
    out.set(k, (out.get(k) ?? 0) + 1);
  }
  return [...out.entries()].sort((a, b) => a[0].localeCompare(b[0]));
}

/** Scoreblad voor export (Excel/PNG). Labels komen uit de vertaling. */
export function sheetOf(
  g: Pick<FreeGameRecord, "mode" | "players" | "teams" | "rounds" | "lowestWins">,
  l: { title: string; round: string; total: string; winner: string; draw: string },
) {
  const r = result(g);
  const sides = g.mode === "pairs" ? g.teams : g.players.map((p) => p.name);
  const footer: (string | number | null)[][] = [[l.total, ...r.perPlayer]];
  if (g.mode === "pairs") g.teams.forEach((n, i) => footer.push([n, r.perTeam[i]]));
  const any = g.rounds.some((x) => x.some((v) => v !== null));
  if (any) footer.push([`🏆 ${l.winner}`, r.draw ? l.draw : r.winners.map((i) => sides[i]).join(" & ")]);
  return {
    sheet: { title: l.title, header: [l.round, ...g.players.map((p) => p.name)], rows: g.rounds.map((x, i) => [i + 1, ...x]), footer },
    // kolommen van de winnaar(s) markeren in de afbeelding
    highlight: any && !r.draw ? g.players.map((_, i) => i).filter((i) => r.won(i)) : [],
  };
}

