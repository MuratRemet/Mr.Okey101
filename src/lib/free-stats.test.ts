import { describe, expect, it } from "vitest";
import { headToHead, perPeriod, playerStats, result, type FreeGameRecord } from "./free-stats";

const g = (over: Partial<FreeGameRecord>): FreeGameRecord => ({
  id: Math.random().toString(),
  mode: "solo",
  players: [{ name: "Ali", color: "" }, { name: "Veli", color: "" }],
  teams: ["A", "B"],
  rounds: [[10, 20]],
  lowestWins: true,
  startedAt: "2026-12-12T18:00:00Z",
  finishedAt: "2026-12-12T19:00:00Z",
  ...over,
});

describe("statistieken vrij scorebord", () => {
  it("winnaar: laagste of hoogste, gelijkspel, paren", () => {
    expect(result(g({})).won(0)).toBe(true);
    expect(result(g({ lowestWins: false })).won(1)).toBe(true);
    expect(result(g({ rounds: [[10, 10]] })).draw).toBe(true);
    const pairs = g({ mode: "pairs", players: ["A1", "B1", "A2", "B2"].map((name) => ({ name, color: "" })), rounds: [[5, 50, 5, 50]] });
    expect(result(pairs).perTeam).toEqual([10, 100]);
    expect(result(pairs).won(2)).toBe(true);
    expect(result(pairs).won(1)).toBe(false);
  });
  it("per speler: gespeeld, gewonnen, %, gemiddelde, beste, namen hoofdletterongevoelig", () => {
    const h = [g({}), g({ rounds: [[30, 5]], finishedAt: "2026-12-13T10:00:00Z" }), g({ players: [{ name: "ali ", color: "" }, { name: "Veli", color: "" }], rounds: [[1, 2], [1, 2]] })];
    const s = playerStats(h);
    const ali = s.find((x) => x.name.toLowerCase() === "ali")!;
    expect(ali).toMatchObject({ games: 3, wins: 2, losses: 1, winRate: 67, avgScore: 14, best: 2, lastPlayed: "2026-12-13T10:00:00Z" });
    expect(headToHead(h, "Ali", "veli")).toEqual({ games: 3, aWins: 2, bWins: 1 });
  });
  it("per week/maand/jaar", () => {
    const h = [g({ finishedAt: "2026-12-12T10:00:00Z" }), g({ finishedAt: "2026-12-14T10:00:00Z" }), g({ finishedAt: "2027-01-02T10:00:00Z" })];
    expect(perPeriod(h, "month")).toEqual([["2026-12", 2], ["2027-01", 1]]);
    expect(perPeriod(h, "year")).toEqual([["2026", 2], ["2027", 1]]);
    expect(perPeriod(h, "week").map((x) => x[0])).toEqual(["2026-W50", "2026-W51", "2026-W53"]);
  });
});
