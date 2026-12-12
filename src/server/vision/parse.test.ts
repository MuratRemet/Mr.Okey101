import { describe, expect, it } from "vitest";
import { extractJson, parseRecognition } from "./parse";

describe("herkenning omzetten", () => {
  it("haalt JSON uit een antwoord met tekst eromheen", () => {
    expect(extractJson('Hier is het: {"tiles":[{"color":"red","number":7}],"uncertain":0} klaar')).toEqual({ tiles: [{ color: "red", number: 7 }], uncertain: 0 });
    expect(extractJson("geen json")).toBeNull();
  });
  it("accepteert alleen geldige stenen", () => {
    const r = parseRecognition({
      tiles: [
        { color: "Red", number: 7 },
        { color: "orange", number: "12" },
        { color: "kırmızı", number: 1 },
        { color: "purple", number: 3 },
        { color: "blue", number: 14 },
        { color: "blue", number: 2.5 },
        { fake: true },
        "rommel",
      ],
      uncertain: 2,
    });
    expect(r.tiles).toEqual([{ color: "red", number: 7 }, { color: "yellow", number: 12 }, { color: "red", number: 1 }, { fake: true }]);
    expect(r.uncertain).toBe(2);
  });
  it("max 2 van dezelfde steen, max 2 sahte okeys, max 22 stenen", () => {
    const r = parseRecognition({ tiles: [...Array(3).fill({ color: "black", number: 5 }), ...Array(3).fill({ fake: true })] });
    expect(r.tiles.filter((t) => "color" in t)).toHaveLength(2);
    expect(r.tiles.filter((t) => "fake" in t)).toHaveLength(2);
    const many = parseRecognition({ tiles: Array.from({ length: 40 }, (_, i) => ({ color: ["red", "yellow", "blue", "black"][i % 4], number: (i % 13) + 1 })) });
    expect(many.tiles).toHaveLength(22);
  });
  it("turquoise/groen = blauw, oranje = geel (zoals op echte sets)", () => {
    const r = parseRecognition({ tiles: [{ color: "teal", number: 6 }, { color: "green", number: 9 }, { color: "orange", number: 13 }] });
    expect(r.tiles).toEqual([{ color: "blue", number: 6 }, { color: "blue", number: 9 }, { color: "yellow", number: 13 }]);
  });
  it("onzin geeft een lege lijst", () => {
    expect(parseRecognition(null)).toEqual({ tiles: [], uncertain: 0 });
  });
});
