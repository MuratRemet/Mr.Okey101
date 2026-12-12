// Zet het antwoord van de beeldherkenning om naar een veilige lijst stenen. Puur, dus testbaar.
// Alles wat niet klopt (onbekende kleur, getal buiten 1–13, te veel van dezelfde steen) wordt weggelaten.

import { COLORS, type TileColor } from "../game-engine/tiles";

export type SeenTile = { color: TileColor; number: number } | { fake: true };

export interface Recognition {
  tiles: SeenTile[];
  /** Aantal stenen dat de herkenning niet zeker wist (alleen ter informatie). */
  uncertain: number;
}

const MAX_TILES = 22;

// Op echte stenen is "blauw" vaak turquoise/groen en "geel" vaak oranje (zie de foto's van Murat, 12-12-2026).
const COLOR_ALIASES: Record<string, TileColor> = {
  red: "red", kirmizi: "red", "kırmızı": "red", rood: "red",
  yellow: "yellow", orange: "yellow", sari: "yellow", "sarı": "yellow", geel: "yellow", oranje: "yellow", turuncu: "yellow",
  blue: "blue", mavi: "blue", blauw: "blue", teal: "blue", turquoise: "blue", green: "blue", "yeşil": "blue", yesil: "blue", groen: "blue", cyan: "blue",
  black: "black", siyah: "black", zwart: "black",
};

/** Haalt het eerste JSON-object uit een tekst (de AI zet er soms uitleg omheen). */
export function extractJson(text: string): unknown {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    return null;
  }
}

export function parseRecognition(raw: unknown): Recognition {
  const obj = (raw && typeof raw === "object" ? raw : {}) as { tiles?: unknown; uncertain?: unknown };
  const list = Array.isArray(obj.tiles) ? obj.tiles : [];
  const tiles: SeenTile[] = [];
  const count = new Map<string, number>();
  let fakes = 0;
  for (const item of list) {
    if (tiles.length >= MAX_TILES) break;
    if (!item || typeof item !== "object") continue;
    const t = item as { color?: unknown; number?: unknown; fake?: unknown };
    if (t.fake === true) {
      if (fakes < 2) {
        tiles.push({ fake: true });
        fakes++;
      }
      continue;
    }
    const color = COLOR_ALIASES[String(t.color ?? "").toLowerCase().trim()];
    const number = Number(t.number);
    if (!color || !Number.isInteger(number) || number < 1 || number > 13) continue;
    const key = `${color}-${number}`;
    if ((count.get(key) ?? 0) >= 2) continue; // in een Okey-set bestaat elke steen maar twee keer
    count.set(key, (count.get(key) ?? 0) + 1);
    tiles.push({ color, number });
  }
  const uncertain = Number(obj.uncertain);
  return { tiles, uncertain: Number.isInteger(uncertain) && uncertain > 0 ? Math.min(uncertain, 22) : 0 };
}

export { COLORS };
