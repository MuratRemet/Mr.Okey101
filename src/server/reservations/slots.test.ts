import { describe, expect, it } from "vitest";
import { localToUtc, pickTable, RESERVATION_DEFAULTS, sanitizeReservationSettings, slotsForDay, utcToLocal } from "./slots";

const TZ = "Europe/Amsterdam";
const s = { ...RESERVATION_DEFAULTS, enabled: true, hours: Array.from({ length: 7 }, () => ({ open: "18:00", close: "01:00" })) };

describe("tijdzones", () => {
  it("winter- en zomertijd", () => {
    expect(localToUtc("2026-12-12", "20:00", TZ).toISOString()).toBe("2026-12-12T19:00:00.000Z");
    expect(localToUtc("2026-07-01", "20:00", TZ).toISOString()).toBe("2026-07-01T18:00:00.000Z");
    expect(localToUtc("2027-03-28", "03:00", TZ).toISOString()).toBe("2027-03-28T01:00:00.000Z"); // dag van de wissel
    expect(utcToLocal(new Date("2026-12-12T23:30:00Z"), TZ)).toEqual({ date: "2026-12-13", time: "00:30" });
    expect(localToUtc("2026-12-12", "20:00", "Europe/Istanbul").toISOString()).toBe("2026-12-12T17:00:00.000Z");
  });
});

describe("tijdsloten", () => {
  const now = new Date("2026-12-12T12:00:00Z");
  it("open 18–01, 2 uur: laatste begin 23:00; na middernacht goed", () => {
    const sl = slotsForDay("2026-12-12", s, TZ, now);
    expect(sl[0].time).toBe("18:00");
    expect(sl.at(-1)!.time).toBe("23:00");
    expect(sl.length).toBe(11);
    const late = slotsForDay("2026-12-12", { ...s, durationMinutes: 60, hours: s.hours.map(() => ({ open: "22:00", close: "02:00" })) }, TZ, now);
    expect(late.map((x) => x.time)).toEqual(["22:00", "22:30", "23:00", "23:30", "00:00", "00:30", "01:00"]);
    expect(late.at(-1)!.start.toISOString()).toBe("2026-12-13T00:00:00.000Z");
  });
  it("vooraankondiging, gesloten dag, te ver vooruit, verleden", () => {
    expect(slotsForDay("2026-12-12", s, TZ, new Date("2026-12-12T18:10:00Z"))[0].time).toBe("20:30"); // 19:10 lokaal + 60 min
    const closed = { ...s, hours: s.hours.map((h, i) => (i === 6 ? null : h)) }; // 12-12-2026 is een zaterdag
    expect(slotsForDay("2026-12-12", closed, TZ, now)).toEqual([]);
    expect(slotsForDay("2027-02-01", s, TZ, now)).toEqual([]);
    expect(slotsForDay("2026-12-11", s, TZ, now)).toEqual([]);
  });
});

describe("tafel kiezen", () => {
  const T = [
    { id: "a", label: "1", seats: 4, blocked: false },
    { id: "b", label: "2", seats: 2, blocked: false },
    { id: "c", label: "3", seats: 6, blocked: false },
    { id: "d", label: "4", seats: 2, blocked: true },
  ];
  const at = (h: number) => new Date(Date.UTC(2026, 11, 12, h));
  it("kleinste passende vrije tafel", () => {
    expect(pickTable(T, [], at(19), at(21), 2)!.id).toBe("b");
    expect(pickTable(T, [{ tableId: "b", start: at(20), end: at(22) }], at(19), at(21), 2)!.id).toBe("a");
    expect(pickTable(T, [{ tableId: "b", start: at(21), end: at(23) }], at(19), at(21), 2)!.id).toBe("b"); // aansluitend mag
    expect(pickTable(T, [], at(19), at(21), 7)).toBeNull();
  });
  it("instellingen opschonen", () => {
    const x = sanitizeReservationSettings({ enabled: true, durationMinutes: 999, slotMinutes: 7, hours: [{ open: "25:00", close: "02:00" }] });
    expect(x.durationMinutes).toBe(480);
    expect(x.slotMinutes).toBe(30);
    expect(x.hours[0]).toBeNull();
    expect(x.hours[1]).toBeNull();
  });
});
