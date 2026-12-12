// Ondersteunde talen. Een nieuwe taal toevoegen (bijv. Duits):
// 1. Voeg "de" toe aan deze lijst
// 2. Maak src/i18n/de.json (kopie van nl.json, vertaald)
// 3. Voeg de regel voor "de" toe in src/i18n/dictionaries.ts
export const locales = ["nl", "tr", "en", "de"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "nl";

export const localeNames: Record<Locale, string> = {
  nl: "Nederlands",
  tr: "Türkçe",
  en: "English",
  de: "Deutsch",
};

export function hasLocale(value: string): value is Locale {
  return (locales as readonly string[]).includes(value);
}
