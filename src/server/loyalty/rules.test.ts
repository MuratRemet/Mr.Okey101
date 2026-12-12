import { describe, expect, it } from "vitest";
import { memberCodeOf, pointsForCents, sanitizeLoyalty } from "./rules";

describe("loyaliteit", () => {
  it("punten per euro, naar beneden afgerond", () => {
    expect(pointsForCents(575, 1)).toBe(5);
    expect(pointsForCents(575, 2)).toBe(10);
    expect(pointsForCents(99, 5)).toBe(0);
  });
  it("instellingen veilig", () => {
    const s = sanitizeLoyalty({ enabled: true, pointsPerGame: -5, pointsPerEuro: "abc", minHands: 99 });
    expect(s).toMatchObject({ enabled: true, pointsPerGame: 0, pointsPerEuro: 1, minHands: 20 });
    expect(sanitizeLoyalty(null).enabled).toBe(false);
  });
  it("klantcode: 8 tekens, vast per account", async () => {
    const a = await memberCodeOf("abc");
    expect(a).toMatch(/^[0-9A-F]{8}$/);
    expect(await memberCodeOf("abc")).toBe(a);
    expect(await memberCodeOf("abd")).not.toBe(a);
  });
});
