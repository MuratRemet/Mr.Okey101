// Toernooien: pure logica (schema maken, winnaar doorschuiven, stand berekenen). Geen database: goed testbaar.
// Een wedstrijd is altijd kant A tegen kant B; een kant is een speler of een paar (101 in teams: 2 tegen 2 aan één tafel).

export type Format = "knockout" | "league";

export interface PlannedMatch {
  round: number; // 1 = eerste ronde
  position: number; // 0, 1, 2 … binnen de ronde
  a: string | null; // entry-id of null (nog onbekend of vrije plek)
  b: string | null;
  bye: boolean; // één kant heeft geen tegenstander en gaat automatisch door
}

/** Schudden met een vaste 'seed', zodat loten reproduceerbaar en testbaar is. */
export function shuffle<T>(list: T[], seed: number): T[] {
  const out = [...list];
  let s = seed >>> 0 || 1;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Standaard plaatsingsvolgorde (1 tegen laagste, 2 tegen op-één-na-laagste …), zodat vrije plekken eerlijk verdeeld zijn. */
function seedOrder(size: number): number[] {
  let order = [1];
  while (order.length < size) {
    const n = order.length * 2;
    order = order.flatMap((x) => [x, n + 1 - x]);
  }
  return order;
}

/** Knock-out-schema voor 2 of meer deelnemers. Ronde 1 vult aan tot een macht van 2 met vrije plekken (byes). */
export function planKnockout(entryIds: string[]): PlannedMatch[] {
  const n = entryIds.length;
  if (n < 2) return [];
  let size = 2;
  while (size < n) size *= 2;
  const order = seedOrder(size); // plaats → seednummer (1-based)
  const slot = (i: number) => (order[i] <= n ? entryIds[order[i] - 1] : null);
  const out: PlannedMatch[] = [];
  for (let p = 0; p < size / 2; p++) {
    const a = slot(2 * p), b = slot(2 * p + 1);
    out.push({ round: 1, position: p, a, b, bye: !a || !b });
  }
  for (let r = 2, m = size / 4; m >= 1; r++, m /= 2) for (let p = 0; p < m; p++) out.push({ round: r, position: p, a: null, b: null, bye: false });
  return out;
}

export const roundsInKnockout = (entries: number) => Math.max(1, Math.ceil(Math.log2(Math.max(2, entries))));

/** Waar gaat de winnaar van (ronde, positie) heen? */
export const nextSlot = (round: number, position: number) => ({ round: round + 1, position: Math.floor(position / 2), side: position % 2 === 0 ? ("a" as const) : ("b" as const) });

/** Competitie: iedereen speelt één keer tegen iedereen (cirkelmethode). Oneven aantal = elke ronde één vrije speler. */
export function planLeague(entryIds: string[]): PlannedMatch[] {
  if (entryIds.length < 2) return [];
  const list: (string | null)[] = [...entryIds];
  if (list.length % 2) list.push(null);
  const n = list.length;
  const out: PlannedMatch[] = [];
  for (let r = 0; r < n - 1; r++) {
    let pos = 0;
    for (let i = 0; i < n / 2; i++) {
      const x = list[i], y = list[n - 1 - i];
      if (x && y) out.push({ round: r + 1, position: pos++, a: r % 2 ? y : x, b: r % 2 ? x : y, bye: false });
    }
    list.splice(1, 0, list.pop()!); // eerste blijft staan, de rest draait
  }
  return out;
}

export interface MatchResult {
  a: string | null;
  b: string | null;
  scoreA: number | null;
  scoreB: number | null;
  winner: string | null; // null + beide scores = gelijkspel
  done: boolean;
}
export interface PointsConfig {
  win: number;
  draw: number;
  loss: number;
  /** 101: laagste totaal is beter. Bepaalt het saldo als tiebreaker. */
  lowestWins: boolean;
}
export interface Standing {
  entryId: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  points: number;
  scoreFor: number;
  scoreAgainst: number;
  /** Saldo vanuit 'beter is groter': bij laagste-wint = tegen − voor. */
  diff: number;
  rank: number;
}

/** Stand van een competitie: punten, dan saldo, dan onderling resultaat, dan naam/volgorde van inschrijving. */
export function standings(entryIds: string[], matches: MatchResult[], cfg: PointsConfig): Standing[] {
  const map = new Map(entryIds.map((id) => [id, { entryId: id, played: 0, won: 0, drawn: 0, lost: 0, points: 0, scoreFor: 0, scoreAgainst: 0, diff: 0, rank: 0 }]));
  for (const m of matches) {
    if (!m.done || !m.a || !m.b) continue;
    const A = map.get(m.a), B = map.get(m.b);
    if (!A || !B) continue;
    A.played++;
    B.played++;
    A.scoreFor += m.scoreA ?? 0;
    A.scoreAgainst += m.scoreB ?? 0;
    B.scoreFor += m.scoreB ?? 0;
    B.scoreAgainst += m.scoreA ?? 0;
    if (!m.winner) {
      A.drawn++;
      B.drawn++;
      A.points += cfg.draw;
      B.points += cfg.draw;
    } else {
      const [w, l] = m.winner === m.a ? [A, B] : [B, A];
      w.won++;
      l.lost++;
      w.points += cfg.win;
      l.points += cfg.loss;
    }
  }
  const rows = [...map.values()].map((s) => ({ ...s, diff: cfg.lowestWins ? s.scoreAgainst - s.scoreFor : s.scoreFor - s.scoreAgainst }));
  const h2h = (x: string, y: string) => {
    const m = matches.find((k) => k.done && ((k.a === x && k.b === y) || (k.a === y && k.b === x)));
    return m?.winner === x ? -1 : m?.winner === y ? 1 : 0;
  };
  const idx = new Map(entryIds.map((id, i) => [id, i]));
  rows.sort((p, q) => q.points - p.points || q.diff - p.diff || h2h(p.entryId, q.entryId) || idx.get(p.entryId)! - idx.get(q.entryId)!);
  rows.forEach((r, i) => {
    const prev = rows[i - 1];
    r.rank = prev && prev.points === r.points && prev.diff === r.diff ? prev.rank : i + 1;
  });
  return rows;
}

/** Winnaar bepalen uit de scores (voor het invoerformulier). null = gelijk. */
export function winnerFromScores(scoreA: number, scoreB: number, lowestWins: boolean): "a" | "b" | null {
  if (scoreA === scoreB) return null;
  return (scoreA < scoreB) === lowestWins ? "a" : "b";
}
