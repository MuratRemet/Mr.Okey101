/** Bedrag in centen netjes tonen, bijv. 350 → "€ 3,50" (nl) of "₺3.50". */
export function money(cents: number, currency: string, lang: string): string {
  try {
    return new Intl.NumberFormat(lang, { style: "currency", currency }).format(cents / 100);
  } catch {
    return `${(cents / 100).toFixed(2)} ${currency}`;
  }
}
