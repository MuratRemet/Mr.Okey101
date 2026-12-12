// Rekenhulp: zoekt in een hand Okey-stenen de beste opening.
// - Series (per): 3 of meer opeenvolgende getallen in dezelfde kleur, 1 t/m 13. 12-13-1 telt niet (geen omloop).
// - Sets (grup): 3 of 4 dezelfde getallen in verschillende kleuren.
// - Okey (joker) mag elke steen vervangen en telt als de waarde van die steen.
// - Paren (çift): twee identieke stenen; een okey vormt een paar met elke losse steen.
// Puur rekenwerk: geen database, ook bruikbaar in de browser en later voor de camera.

export const COLORS = ["red", "yellow", "blue", "black"] as const;
export type TileColor = (typeof COLORS)[number];
export interface Tile {
  color: TileColor;
  number: number; // 1..13
}

export type MeldTile = { joker: false; color: TileColor; number: number } | { joker: true; color: TileColor; number: number };
export interface Meld {
  kind: "run" | "set";
  tiles: MeldTile[];
  points: number;
}

export interface HandAnalysis {
  /** Beste combinatie van series en sets (meeste punten). */
  melds: Meld[];
  points: number;
  canOpen: boolean;
  openingMinimum: number;
  /** Aantal paren dat je kunt maken (okeys meegerekend). */
  pairs: number;
  pairsToOpen: number;
  canOpenPairs: boolean;
  /** Stenen die niet in de beste opening zitten. */
  unused: Tile[];
  unusedJokers: number;
  tileCount: number;
}

type Counts = number[][]; // [kleur][getal]

function emptyCounts(): Counts {
  return COLORS.map(() => new Array(14).fill(0));
}

interface Best {
  points: number;
  melds: Meld[];
}

/** Zoekt de opening met de meeste punten. Exact (geen gok), met geheugen zodat het ook voor 22 stenen snel is. */
function bestMelds(counts: Counts, jokers: number): Best {
  const memo = new Map<string, Best>();

  function key(j: number) {
    return counts.map((r) => r.join("")).join("|") + "#" + j;
  }

  function dfs(j: number): Best {
    // Eerste steen die nog over is
    let c = -1;
    let n = -1;
    outer: for (let ci = 0; ci < 4; ci++) {
      for (let ni = 1; ni <= 13; ni++) {
        if (counts[ci][ni] > 0) {
          c = ci;
          n = ni;
          break outer;
        }
      }
    }
    if (c < 0) return { points: 0, melds: [] };
    const k = key(j);
    const cached = memo.get(k);
    if (cached) return cached;

    // Optie 1: deze steen niet gebruiken
    counts[c][n]--;
    let best = dfs(j);
    counts[c][n]++;

    // Optie 2: series in kleur c die deze steen bevatten
    for (let s = Math.max(1, n - 12); s <= n; s++) {
      for (let e = Math.max(n, s + 2); e <= 13; e++) {
        let need = 0;
        for (let x = s; x <= e; x++) if (x !== n && counts[c][x] === 0) need++;
        if (need > j) {
          // Langer maken heeft alleen zin als er nog okeys over zijn; bij te weinig okeys stoppen.
          if (e > n) break;
          continue;
        }
        const used: MeldTile[] = [];
        let pts = 0;
        for (let x = s; x <= e; x++) {
          if (x === n || counts[c][x] > 0) {
            counts[c][x]--;
            used.push({ joker: false, color: COLORS[c], number: x });
          } else {
            used.push({ joker: true, color: COLORS[c], number: x });
          }
          pts += x;
        }
        const rest = dfs(j - need);
        if (rest.points + pts > best.points) best = { points: rest.points + pts, melds: [{ kind: "run", tiles: used, points: pts }, ...rest.melds] };
        for (const u of used) if (!u.joker) counts[COLORS.indexOf(u.color)][u.number]++;
      }
    }

    // Optie 3: sets van getal n met deze steen
    const others = [0, 1, 2, 3].filter((x) => x !== c);
    for (let mask = 0; mask < 8; mask++) {
      const chosen = others.filter((_, i) => mask & (1 << i));
      if (chosen.some((x) => counts[x][n] === 0)) continue;
      for (const size of [3, 4]) {
        const need = size - 1 - chosen.length;
        if (need < 0 || need > j) continue;
        const freeColors = others.filter((x) => !chosen.includes(x));
        counts[c][n]--;
        for (const x of chosen) counts[x][n]--;
        const used: MeldTile[] = [
          { joker: false, color: COLORS[c], number: n },
          ...chosen.map((x) => ({ joker: false as const, color: COLORS[x], number: n })),
          ...freeColors.slice(0, need).map((x) => ({ joker: true as const, color: COLORS[x], number: n })),
        ];
        const pts = n * size;
        const rest = dfs(j - need);
        if (rest.points + pts > best.points) best = { points: rest.points + pts, melds: [{ kind: "set", tiles: used, points: pts }, ...rest.melds] };
        counts[c][n]++;
        for (const x of chosen) counts[x][n]++;
      }
    }

    memo.set(k, best);
    return best;
  }

  return dfs(jokers);
}

/** Hoeveel paren kun je maken? Twee gelijke stenen = paar; een okey maakt van een losse steen een paar; twee okeys samen ook. */
export function countPairs(tiles: Tile[], jokers: number): number {
  const counts = emptyCounts();
  for (const t of tiles) counts[COLORS.indexOf(t.color)][t.number]++;
  let pairs = 0;
  let singles = 0;
  for (const row of counts)
    for (let n = 1; n <= 13; n++) {
      pairs += Math.floor(row[n] / 2);
      singles += row[n] % 2;
    }
  const withSingles = Math.min(singles, jokers);
  return pairs + withSingles + Math.floor((jokers - withSingles) / 2);
}

export function validateTiles(tiles: Tile[], jokers: number): string | null {
  if (!Number.isInteger(jokers) || jokers < 0 || jokers > 2) return "tooManyJokers";
  const counts = emptyCounts();
  for (const t of tiles) {
    const c = COLORS.indexOf(t.color);
    if (c < 0 || !Number.isInteger(t.number) || t.number < 1 || t.number > 13) return "invalidTile";
    if (++counts[c][t.number] > 2) return "tooManyOfTile";
  }
  if (tiles.length + jokers > 22) return "tooManyTiles";
  return null;
}

export function analyzeHand(tiles: Tile[], jokers: number, opts: { openingMinimum: number; pairsToOpen: number }): HandAnalysis {
  const err = validateTiles(tiles, jokers);
  if (err) throw new Error(err);
  const counts = emptyCounts();
  for (const t of tiles) counts[COLORS.indexOf(t.color)][t.number]++;
  const best = bestMelds(counts, jokers);

  const left = emptyCounts();
  for (const t of tiles) left[COLORS.indexOf(t.color)][t.number]++;
  let jokersUsed = 0;
  for (const m of best.melds)
    for (const t of m.tiles) {
      if (t.joker) jokersUsed++;
      else left[COLORS.indexOf(t.color)][t.number]--;
    }
  const unused: Tile[] = [];
  left.forEach((row, c) => row.forEach((cnt, n) => {
    for (let i = 0; i < cnt; i++) unused.push({ color: COLORS[c], number: n });
  }));

  const pairs = countPairs(tiles, jokers);
  return {
    melds: best.melds,
    points: best.points,
    canOpen: best.points >= opts.openingMinimum,
    openingMinimum: opts.openingMinimum,
    pairs,
    pairsToOpen: opts.pairsToOpen,
    canOpenPairs: pairs >= opts.pairsToOpen,
    unused,
    unusedJokers: jokers - jokersUsed,
    tileCount: tiles.length + jokers,
  };
}
