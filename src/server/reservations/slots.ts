// Reserveringen: pure rekenlogica (tijdzones, tijdsloten, vrije tafel kiezen). Geen database: goed testbaar.

export interface OpeningHours {
  open: string; // "HH:MM" lokale tijd
  close: string; // "HH:MM"; kleiner of gelijk aan open = na middernacht (bijv. 14:00–02:00)
}
export interface ReservationSettings {
  enabled: boolean;
  /** Direct bevestigen als er een tafel vrij is; uit = de zaak keurt elke aanvraag goed. */
  autoConfirm: boolean;
  durationMinutes: number;
  slotMinutes: number;
  minNoticeMinutes: number;
  maxDaysAhead: number;
  maxPartySize: number;
  /** Zoveel minuten vóór de reservering toont de tafel 'Gereserveerd'. */
  holdMinutes: number;
  /** Per weekdag (0 = zondag … 6 = zaterdag); null = gesloten. */
  hours: (OpeningHours | null)[];
}

export const RESERVATION_DEFAULTS: ReservationSettings = {
  enabled: false,
  autoConfirm: true,
  durationMinutes: 120,
  slotMinutes: 30,
  minNoticeMinutes: 60,
  maxDaysAhead: 30,
  maxPartySize: 8,
  holdMinutes: 30,
  hours: Array.from({ length: 7 }, () => ({ open: "12:00", close: "01:00" })),
};

const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;
const clamp = (v: unknown, min: number, max: number, d: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : d;
};

/** Onbekende of foute waarden vervangen door veilige standaardwaarden. */
export function sanitizeReservationSettings(raw: unknown): ReservationSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<Record<keyof ReservationSettings, unknown>>;
  const d = RESERVATION_DEFAULTS;
  const slot = [15, 30, 60].includes(Number(r.slotMinutes)) ? Number(r.slotMinutes) : d.slotMinutes;
  const hoursIn = Array.isArray(r.hours) ? r.hours : d.hours;
  return {
    enabled: r.enabled === true,
    autoConfirm: r.autoConfirm === undefined ? d.autoConfirm : r.autoConfirm === true,
    durationMinutes: Math.round(clamp(r.durationMinutes, 30, 480, d.durationMinutes) / 15) * 15,
    slotMinutes: slot,
    minNoticeMinutes: clamp(r.minNoticeMinutes, 0, 2880, d.minNoticeMinutes),
    maxDaysAhead: clamp(r.maxDaysAhead, 1, 180, d.maxDaysAhead),
    maxPartySize: clamp(r.maxPartySize, 1, 50, d.maxPartySize),
    holdMinutes: clamp(r.holdMinutes, 0, 240, d.holdMinutes),
    hours: Array.from({ length: 7 }, (_, i) => {
      const h = hoursIn[i] as Partial<OpeningHours> | null | undefined;
      if (!h || typeof h !== "object") return null;
      return h.open && h.close && TIME.test(h.open) && TIME.test(h.close) ? { open: h.open, close: h.close } : null;
    }),
  };
}

// ── Tijdzones (zonder extra pakket, via Intl) ──────────────────────────

/** Verschil tussen lokale tijd in `tz` en UTC, in minuten, op dat moment (houdt rekening met zomertijd). */
export function tzOffsetMinutes(at: Date, tz: string): number {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" })
      .formatToParts(at)
      .map((x) => [x.type, x.value]),
  );
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return Math.round((asUtc - Math.floor(at.getTime() / 1000) * 1000) / 60000);
}

/** Lokale datum + tijd in `tz` → UTC-moment. */
export function localToUtc(date: string, time: string, tz: string): Date {
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  let t = guess - tzOffsetMinutes(new Date(guess), tz) * 60000;
  t = guess - tzOffsetMinutes(new Date(t), tz) * 60000; // tweede keer: klopt ook rond de zomertijdwissel
  return new Date(t);
}

/** UTC-moment → lokale datum ("YYYY-MM-DD") en tijd ("HH:MM") in `tz`. */
export function utcToLocal(at: Date, tz: string): { date: string; time: string } {
  const local = new Date(at.getTime() + tzOffsetMinutes(at, tz) * 60000);
  const iso = local.toISOString();
  return { date: iso.slice(0, 10), time: iso.slice(11, 16) };
}

export const weekdayOf = (date: string) => {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
};
export const addDays = (date: string, n: number) => {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};
export const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));
const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const fromMin = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

export interface Slot {
  time: string; // lokale begintijd
  start: Date;
  end: Date;
}

/** Mogelijke begintijden op een (lokale) dag: binnen openingstijden, met genoeg tijd vóór sluiting en genoeg vooraankondiging. */
export function slotsForDay(date: string, s: ReservationSettings, tz: string, now = new Date()): Slot[] {
  if (!isDate(date)) return [];
  const today = utcToLocal(now, tz).date;
  if (date < today || date > addDays(today, s.maxDaysAhead)) return [];
  const h = s.hours[weekdayOf(date)];
  if (!h) return [];
  const open = toMin(h.open);
  let close = toMin(h.close);
  if (close <= open) close += 24 * 60;
  const out: Slot[] = [];
  const earliest = now.getTime() + s.minNoticeMinutes * 60000;
  for (let m = Math.ceil(open / s.slotMinutes) * s.slotMinutes; m + s.durationMinutes <= close; m += s.slotMinutes) {
    const day = m >= 24 * 60 ? addDays(date, 1) : date;
    const start = localToUtc(day, fromMin(m), tz);
    if (start.getTime() < earliest) continue;
    out.push({ time: fromMin(m), start, end: new Date(start.getTime() + s.durationMinutes * 60000) });
  }
  return out;
}

export const overlaps = (a: { start: Date; end: Date }, b: { start: Date; end: Date }) => a.start < b.end && b.start < a.end;

export interface TableForBooking {
  id: string;
  label: string;
  seats: number;
  blocked: boolean;
}
export interface Busy {
  tableId: string | null;
  start: Date;
  end: Date;
}

/** Kleinste tafel die past en op dat moment vrij is (grote tafels blijven zo over voor grote groepen). */
export function pickTable(tables: TableForBooking[], busy: Busy[], start: Date, end: Date, party: number): TableForBooking | null {
  const free = tables.filter((t) => !t.blocked && t.seats >= party && !busy.some((b) => b.tableId === t.id && overlaps(b, { start, end })));
  free.sort((a, b) => a.seats - b.seats || a.label.localeCompare(b.label, undefined, { numeric: true }));
  return free[0] ?? null;
}
