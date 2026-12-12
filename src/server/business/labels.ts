// Invoer voor tafelnummers en namen. Los van de database, zodat het makkelijk te testen is.

export const MAX_TABLES_PER_REQUEST = 50;

export function cleanText(raw: string, max: number): string {
  return raw.replace(/[\u0000-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim().slice(0, max);
}

/**
 * Zet invoer om in een lijst tafelnummers.
 * "7" → ["7"], "1-10" → ["1",…,"10"], "1-4, Terras 1, Terras 2" → ["1","2","3","4","Terras 1","Terras 2"].
 * Geeft null bij ongeldige invoer of meer dan MAX_TABLES_PER_REQUEST tafels.
 */
export function parseTableLabels(raw: string): string[] | null {
  const out: string[] = [];
  for (const part of raw.split(",").map((p) => cleanText(p, 20)).filter(Boolean)) {
    const range = /^(\d{1,4})\s*-\s*(\d{1,4})$/.exec(part);
    if (range) {
      const [from, to] = [Number(range[1]), Number(range[2])];
      if (to < from || to - from + 1 > MAX_TABLES_PER_REQUEST) return null;
      for (let n = from; n <= to; n++) out.push(String(n));
    } else {
      out.push(part);
    }
    if (out.length > MAX_TABLES_PER_REQUEST) return null;
  }
  const unique = [...new Set(out)];
  return unique.length ? unique : null;
}

/** Sorteert tafelnummers natuurlijk: 2 vóór 10, "Terras 2" vóór "Terras 10". */
export function compareLabels(a: string, b: string): number {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
}
