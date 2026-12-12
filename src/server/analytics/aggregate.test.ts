import { describe, expect, it } from "vitest";
import { analyticsCsv, bucketFor, bucketKey, bucketsBetween, buildAnalytics } from "./aggregate";

const TZ = "Europe/Amsterdam";
const now = new Date("2026-12-12T20:00:00Z");

describe("bedrijfscijfers", () => {
  it("periodes", () => {
    expect([bucketFor(7), bucketFor(90), bucketFor(365)]).toEqual(["day", "week", "month"]);
    expect(bucketKey("2026-12-12", "week")).toBe("2026-12-07"); // zaterdag → maandag
    expect(bucketsBetween("2026-12-01", "2026-12-07", "day").length).toBe(7);
    expect(bucketsBetween("2026-10-01", "2026-12-12", "month")).toEqual(["2026-10", "2026-11", "2026-12"]);
  });
  it("omzet, uren (lokale tijd), producten, reserveringen, sparen", () => {
    const a = buildAnalytics(
      {
        bills: [{ createdAt: new Date("2026-12-12T19:30:00Z"), totalCents: 1000 }, { createdAt: new Date("2026-12-11T22:30:00Z"), totalCents: 500 }],
        orders: [{ createdAt: now, totalCents: 1000, status: "served" }, { createdAt: now, totalCents: 300, status: "cancelled" }],
        items: [
          { name: "Thee", quantity: 4, unitPriceCents: 150, cancelled: false },
          { name: "thee ", quantity: 2, unitPriceCents: 150, cancelled: false },
          { name: "Koffie", quantity: 1, unitPriceCents: 275, cancelled: false },
          { name: "Cola", quantity: 9, unitPriceCents: 250, cancelled: true },
        ],
        reservations: [
          { startAt: now, status: "seated", partySize: 4, source: "online" },
          { startAt: now, status: "no_show", partySize: 2, source: "online" },
          { startAt: now, status: "cancelled", partySize: 2, source: "staff" },
        ],
        ledger: [{ points: 10, reason: "game", userId: "a" }, { points: 12, reason: "order", userId: "b" }, { points: -20, reason: "redeem", userId: "b" }],
        games: [{ startedAt: now }],
      },
      TZ,
      7,
      now,
    );
    expect(a.labels.at(-1)).toBe("2026-12-12");
    expect(a.revenue).toMatchObject({ totalCents: 1500, bills: 2, avgBillCents: 750 });
    expect(a.revenue.series.slice(-2)).toEqual([500, 1000]);
    expect(a.revenue.byHour[20]).toBe(1000); // 19:30Z = 20:30 lokaal
    expect(a.revenue.byHour[23]).toBe(500);
    expect(a.orders).toEqual({ count: 1, cancelled: 1, avgOrderCents: 1000 });
    expect(a.topItems[0]).toEqual({ name: "Thee", quantity: 6, revenueCents: 900 });
    expect(a.topItems.some((x) => x.name === "Cola")).toBe(false);
    expect(a.reservations).toMatchObject({ total: 3, guests: 4, noShowRate: 50, onlineShare: 67 });
    expect(a.loyalty).toEqual({ issued: 22, redeemed: 20, activeMembers: 2 });
    expect(analyticsCsv(a, ["Periode", "Omzet", "Spellen", "Reserveringen"]).split("\r\n").at(-1)).toBe('"2026-12-12";"10.00";"1";"3"');
  });
});
