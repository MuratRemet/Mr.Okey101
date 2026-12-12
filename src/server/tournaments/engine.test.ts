import { describe, expect, it } from "vitest";
import { nextSlot, planKnockout, planLeague, shuffle, standings, winnerFromScores } from "./engine";

const ids = (n: number) => Array.from({ length: n }, (_, i) => `e${i + 1}`);

describe("knock-out", () => {
  it("8 deelnemers: 4+2+1 wedstrijden, geen byes", () => {
    const m = planKnockout(ids(8));
    expect(m.length).toBe(7);
    expect(m.filter((x) => x.round === 1).every((x) => x.a && x.b && !x.bye)).toBe(true);
    expect(m.find((x) => x.round === 1 && x.position === 0)).toMatchObject({ a: "e1", b: "e8" });
  });
  it("5 deelnemers: 3 byes, nummers 1–3 krijgen een vrije ronde", () => {
    const r1 = planKnockout(ids(5)).filter((x) => x.round === 1);
    expect(r1.length).toBe(4);
    expect(r1.filter((x) => x.bye).map((x) => x.a ?? x.b).sort()).toEqual(["e1", "e2", "e3"]);
    expect(r1.find((x) => !x.bye)).toMatchObject({ a: "e4", b: "e5" });
  });
  it("doorschuiven", () => {
    expect(nextSlot(1, 0)).toEqual({ round: 2, position: 0, side: "a" });
    expect(nextSlot(1, 3)).toEqual({ round: 2, position: 1, side: "b" });
  });
  it("loten is reproduceerbaar", () => {
    expect(shuffle(ids(6), 42)).toEqual(shuffle(ids(6), 42));
    expect(shuffle(ids(6), 42).sort()).toEqual(ids(6).sort());
  });
});

describe("competitie", () => {
  it("iedereen 1× tegen iedereen, ook bij oneven aantal", () => {
    for (const n of [4, 5, 6]) {
      const m = planLeague(ids(n));
      expect(m.length).toBe((n * (n - 1)) / 2);
      const pairs = new Set(m.map((x) => [x.a, x.b].sort().join("-")));
      expect(pairs.size).toBe(m.length);
      for (let r = 1; r <= Math.max(...m.map((x) => x.round)); r++) {
        const inRound = m.filter((x) => x.round === r).flatMap((x) => [x.a, x.b]);
        expect(new Set(inRound).size).toBe(inRound.length); // niemand twee keer in een ronde
      }
    }
  });
  it("stand: punten, saldo (laagste wint), onderling", () => {
    const cfg = { win: 3, draw: 1, loss: 0, lowestWins: true };
    const s = standings(["a", "b", "c"], [
      { a: "a", b: "b", scoreA: 100, scoreB: 300, winner: "a", done: true },
      { a: "b", b: "c", scoreA: 150, scoreB: 160, winner: "b", done: true },
      { a: "c", b: "a", scoreA: 200, scoreB: 200, winner: null, done: true },
    ], cfg);
    expect(s.map((x) => [x.entryId, x.points, x.diff, x.rank])).toEqual([["a", 4, 200, 1], ["b", 3, -190, 2], ["c", 1, -10, 3]]);
    expect(winnerFromScores(100, 300, true)).toBe("a");
    expect(winnerFromScores(100, 300, false)).toBe("b");
    expect(winnerFromScores(5, 5, true)).toBeNull();
  });
});
