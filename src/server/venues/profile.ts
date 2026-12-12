// Openbaar profiel van een zaak (voor de gids 'Zaken vinden'): pure functies, goed testbaar.
import { utcToLocal, weekdayOf, type OpeningHours } from "../reservations/slots";

export interface VenueProfile {
  /** Zichtbaar in de openbare gids? Standaard nee: de zaak kiest zelf. */
  listed: boolean;
  description: string;
  address: string;
  postalCode: string;
  city: string;
  phone: string;
  website: string;
  instagram: string;
  /** Openingstijden per weekdag (0 = zondag); null = gesloten. */
  hours: (OpeningHours | null)[];
  /** Menukaart (prijzen) openbaar tonen? */
  showMenu: boolean;
}

export const PROFILE_DEFAULTS: VenueProfile = {
  listed: false,
  description: "",
  address: "",
  postalCode: "",
  city: "",
  phone: "",
  website: "",
  instagram: "",
  hours: Array.from({ length: 7 }, () => ({ open: "12:00", close: "01:00" })),
  showMenu: true,
};

const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;
const txt = (v: unknown, max: number) =>
  typeof v === "string"
    ? v
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
        .trim()
        .slice(0, max)
    : "";

/** Alleen echte http(s)-adressen; anders leeg (geen javascript:-links e.d.). */
export function safeUrl(v: unknown): string {
  let s = txt(v, 200);
  if (!s) return "";
  if (!/^https?:\/\//i.test(s)) s = `https://${s}`;
  try {
    const u = new URL(s);
    return (u.protocol === "https:" || u.protocol === "http:") && u.hostname.includes(".") ? u.toString() : "";
  } catch {
    return "";
  }
}

/** Instagram-naam zonder @ en zonder link. */
export const instagramHandle = (v: unknown) => {
  const s = txt(v, 100).replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/^@/, "").replace(/\/.*$/, "");
  return /^[A-Za-z0-9._]{1,30}$/.test(s) ? s : "";
};

export function sanitizeProfile(raw: unknown): VenueProfile {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<Record<keyof VenueProfile, unknown>>;
  const hoursIn = Array.isArray(r.hours) ? r.hours : PROFILE_DEFAULTS.hours;
  return {
    listed: r.listed === true,
    description: txt(r.description, 600),
    address: txt(r.address, 120),
    postalCode: txt(r.postalCode, 12),
    city: txt(r.city, 60),
    phone: txt(r.phone, 30).replace(/[^\d+()\s-]/g, ""),
    website: safeUrl(r.website),
    instagram: instagramHandle(r.instagram),
    hours: Array.from({ length: 7 }, (_, i) => {
      const h = hoursIn[i] as Partial<OpeningHours> | null | undefined;
      return h && typeof h === "object" && h.open && h.close && TIME.test(h.open) && TIME.test(h.close) ? { open: h.open, close: h.close } : null;
    }),
    showMenu: r.showMenu === undefined ? true : r.showMenu === true,
  };
}

const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

/** Is de zaak nu open? Houdt rekening met sluiten na middernacht (bijv. vrijdag 14:00–02:00 → zaterdag 01:30 is open). */
export function isOpenNow(hours: VenueProfile["hours"], tz: string, now = new Date()): boolean {
  const { date, time } = utcToLocal(now, tz);
  const m = toMin(time);
  const today = hours[weekdayOf(date)];
  if (today) {
    const o = toMin(today.open), c = toMin(today.close);
    if (c > o ? m >= o && m < c : m >= o) return true;
  }
  const yWd = (weekdayOf(date) + 6) % 7;
  const y = hours[yWd];
  if (y) {
    const o = toMin(y.open), c = toMin(y.close);
    if (c <= o && m < c) return true;
  }
  return false;
}
