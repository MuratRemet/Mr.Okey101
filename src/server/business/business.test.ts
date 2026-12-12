import { describe, expect, it } from "vitest";
import { compareLabels, parseTableLabels } from "./labels";
import { can, rolePermissions } from "./permissions";

describe("tafelnummers invoeren", () => {
  it("losse nummers, reeksen en namen", () => {
    expect(parseTableLabels("7")).toEqual(["7"]);
    expect(parseTableLabels("1-4")).toEqual(["1", "2", "3", "4"]);
    expect(parseTableLabels("1-3, Terras 1,  Terras 2 ")).toEqual(["1", "2", "3", "Terras 1", "Terras 2"]);
  });
  it("dubbele nummers één keer", () => {
    expect(parseTableLabels("1-3, 2, 3")).toEqual(["1", "2", "3"]);
  });
  it("ongeldig of te veel → null", () => {
    expect(parseTableLabels("")).toBeNull();
    expect(parseTableLabels(" , ")).toBeNull();
    expect(parseTableLabels("10-1")).toBeNull();
    expect(parseTableLabels("1-51")).toBeNull();
    expect(parseTableLabels("1-50")).toHaveLength(50);
    expect(parseTableLabels("1-40, 41-60")).toBeNull();
  });
  it("te lange namen worden ingekort tot 20 tekens", () => {
    expect(parseTableLabels("a".repeat(30))![0]).toHaveLength(20);
  });
  it("natuurlijke volgorde", () => {
    expect(["10", "2", "Terras 10", "Terras 2", "1"].sort(compareLabels)).toEqual(["1", "2", "10", "Terras 2", "Terras 10"]);
  });
});

describe("rechten per rol", () => {
  it("eigenaar mag alles", () => {
    for (const p of rolePermissions.owner) expect(can("owner", p)).toBe(true);
  });
  it("manager beheert tafels en QR, maar geen medewerkers of bedrijfsgegevens", () => {
    expect(can("manager", "tables.manage")).toBe(true);
    expect(can("manager", "qr.manage")).toBe(true);
    expect(can("manager", "members.manage")).toBe(false);
    expect(can("manager", "business.edit")).toBe(false);
  });
  it("bediening mag alleen bekijken en tafels blokkeren/vrijgeven", () => {
    expect(can("service", "business.view")).toBe(true);
    expect(can("service", "tables.block")).toBe(true);
    expect(can("service", "tables.manage")).toBe(false);
    expect(can("service", "qr.manage")).toBe(false);
  });
  it("keuken, kassa en toernooi mogen geen tafels of QR beheren", () => {
    for (const r of ["kitchen", "cashier", "tournament"] as const) {
      expect(can(r, "tables.manage")).toBe(false);
      expect(can(r, "qr.manage")).toBe(false);
      expect(can(r, "tables.block")).toBe(false);
    }
  });
  it("geen lid = geen rechten", () => {
    expect(can(null, "business.view")).toBe(false);
    expect(can(undefined, "business.view")).toBe(false);
  });
});
