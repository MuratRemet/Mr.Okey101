import { describe, expect, it } from "vitest";
import { ExprError, evaluate, tryEvaluate } from "./calc-expr";

describe("rekenmachine (MP2 §9)", () => {
  it("voorbeeld van Murat: 12+13+8+5+10 = 48, ×2 = 96", () => {
    expect(evaluate("12 + 13 + 8 + 5 + 10")).toBe(48);
    expect(evaluate("(12+13+8+5+10)×2")).toBe(96);
  });
  it("volgorde, haakjes, negatief, delen", () => {
    expect(evaluate("2+3×4")).toBe(14);
    expect(evaluate("(2+3)*4")).toBe(20);
    expect(evaluate("-101")).toBe(-101);
    expect(evaluate("202-(-101)")).toBe(303);
    expect(evaluate("101÷2")).toBe(51); // afgerond
    expect(evaluate("−5 + 3")).toBe(-2);
  });
  it("ongeldige invoer geeft een fout, geen crash", () => {
    for (const bad of ["", "2+", "(3", "3)", "abc", "2//3", "1/0", "1.2.3", "alert(1)"]) expect(() => evaluate(bad)).toThrow(ExprError);
    expect(tryEvaluate("2+")).toBeNull();
  });
});
