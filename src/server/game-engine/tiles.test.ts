import { describe, expect, it } from "vitest";
import { analyzeHand, countPairs, type Tile, type TileColor } from "./tiles";

const t = (color: TileColor, ...numbers: number[]): Tile[] => numbers.map((number) => ({ color, number }));
const opts = { openingMinimum: 101, pairsToOpen: 5 };

describe("rekenhulp: beste opening", () => {
  it("een serie telt de som van de getallen", () => {
    const r = analyzeHand(t("red", 10, 11, 12, 13), 0, opts);
    expect(r.points).toBe(46);
    expect(r.melds).toHaveLength(1);
    expect(r.melds[0].kind).toBe("run");
  });
  it("12-13-1 is geen serie", () => {
    expect(analyzeHand(t("blue", 12, 13, 1), 0, opts).points).toBe(0);
  });
  it("set van 3 en van 4 kleuren", () => {
    expect(analyzeHand([...t("red", 9), ...t("blue", 9), ...t("black", 9)], 0, opts).points).toBe(27);
    expect(analyzeHand([...t("red", 9), ...t("blue", 9), ...t("black", 9), ...t("yellow", 9)], 0, opts).points).toBe(36);
  });
  it("twee dezelfde kleuren vormen geen set", () => {
    expect(analyzeHand([...t("red", 9, 9), ...t("blue", 9)], 0, opts).points).toBe(0);
  });
  it("okey vult een gat en telt als de vervangen steen", () => {
    const r = analyzeHand(t("yellow", 11, 13), 1, opts);
    expect(r.points).toBe(36);
    expect(r.melds[0].tiles.find((x) => x.joker)?.number).toBe(12);
    expect(r.unusedJokers).toBe(0);
  });
  it("kiest de indeling met de meeste punten, niet de eerste die past", () => {
    // 13 rood kan in serie 11-12-13 (36) óf in set 13-13-13 (39); samen met 11-12 blauw/zwart is set beter
    const hand = [...t("red", 11, 12, 13), ...t("blue", 13), ...t("black", 13)];
    const r = analyzeHand(hand, 0, opts);
    expect(r.points).toBe(39);
  });
  it("combineert series en sets tot een opening van 101 of meer", () => {
    const hand = [...t("red", 10, 11, 12, 13), ...t("blue", 13), ...t("black", 13), ...t("yellow", 13), ...t("blue", 9, 10, 11), ...t("black", 5, 6, 7)];
    // rood 10-13 = 46 en drie 13'en (39) botsen op rood 13: beste = rood 10-12 (33) + set 13x4 (52) + blauw 9-11 (30) + zwart 5-7 (18) = 133
    const r = analyzeHand(hand, 0, opts);
    expect(r.points).toBe(133);
    expect(r.canOpen).toBe(true);
    expect(r.unused).toHaveLength(0);
  });
  it("niet genoeg punten → canOpen false", () => {
    const r = analyzeHand([...t("red", 1, 2, 3), ...t("blue", 5), ...t("black", 8)], 0, opts);
    expect(r.points).toBe(6);
    expect(r.canOpen).toBe(false);
    expect(r.unused).toHaveLength(2);
  });
  it("volle hand van 22 stenen met 2 okeys is snel", () => {
    const hand = [...t("red", 1, 2, 3, 5, 7, 9, 11, 13), ...t("blue", 2, 4, 6, 8, 10, 12), ...t("black", 1, 3, 13), ...t("yellow", 7, 9, 12)];
    const start = Date.now();
    const r = analyzeHand(hand, 2, opts);
    expect(Date.now() - start).toBeLessThan(2000);
    expect(r.points).toBeGreaterThan(0);
    // controle: de gevonden indeling gebruikt elke steen hoogstens één keer
    const used = r.melds.flatMap((m) => m.tiles.filter((x) => !x.joker));
    expect(used.length + r.unused.length).toBe(hand.length);
  });
  it("ongeldige invoer", () => {
    expect(() => analyzeHand(t("red", 5, 5, 5), 0, opts)).toThrow("tooManyOfTile");
    expect(() => analyzeHand([], 3, opts)).toThrow("tooManyJokers");
    expect(() => analyzeHand(t("red", 14), 0, opts)).toThrow("invalidTile");
  });
});

describe("rekenhulp: paren", () => {
  it("gelijke stenen en okeys", () => {
    expect(countPairs(t("red", 5, 5, 7, 7, 9), 0)).toBe(2);
    expect(countPairs(t("red", 5, 5, 7, 7, 9), 1)).toBe(3);
    expect(countPairs([], 2)).toBe(1);
    expect(countPairs([...t("red", 5), ...t("blue", 5)], 0)).toBe(0); // andere kleur = geen paar
  });
  it("5 paren om te openen", () => {
    const r = analyzeHand([...t("red", 1, 1, 4, 4), ...t("blue", 6, 6, 9, 9), ...t("black", 12)], 1, opts);
    expect(r.pairs).toBe(5);
    expect(r.canOpenPairs).toBe(true);
  });
});
