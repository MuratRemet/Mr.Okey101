import { describe, expect, it } from "vitest";
import { instagramHandle, isOpenNow, safeUrl, sanitizeProfile } from "./profile";

const TZ = "Europe/Amsterdam";
const h = (open: string, close: string) => Array.from({ length: 7 }, () => ({ open, close }));

describe("zaakprofiel", () => {
  it("veilige links", () => {
    expect(safeUrl("kahve-evi.nl")).toBe("https://kahve-evi.nl/");
    expect(safeUrl("javascript:alert(1)")).toBe("");
    expect(safeUrl("http://x")).toBe("");
    expect(instagramHandle("https://instagram.com/kahve.evi/")).toBe("kahve.evi");
    expect(instagramHandle("@kahve_evi")).toBe("kahve_evi");
    expect(instagramHandle("<script>")).toBe("");
  });
  it("opschonen", () => {
    const p = sanitizeProfile({ listed: true, description: "a".repeat(900), phone: "06-123<b>", hours: [null, { open: "99:00", close: "02:00" }] });
    expect(p.description.length).toBe(600);
    expect(p.phone).toBe("06-123");
    expect(p.hours[0]).toBeNull();
    expect(p.hours[1]).toBeNull();
    expect(p.showMenu).toBe(true);
  });
  it("nu open, ook na middernacht", () => {
    const late = h("14:00", "02:00");
    expect(isOpenNow(late, TZ, new Date("2026-12-12T19:00:00Z"))).toBe(true); // 20:00
    expect(isOpenNow(late, TZ, new Date("2026-12-13T00:30:00Z"))).toBe(true); // 01:30 zondag
    expect(isOpenNow(late, TZ, new Date("2026-12-13T02:30:00Z"))).toBe(false); // 03:30
    expect(isOpenNow(late, TZ, new Date("2026-12-12T11:00:00Z"))).toBe(false); // 12:00
    const day = h("10:00", "18:00");
    expect(isOpenNow(day, TZ, new Date("2026-12-12T16:59:00Z"))).toBe(true); // 17:59
    expect(isOpenNow(day, TZ, new Date("2026-12-12T17:00:00Z"))).toBe(false); // 18:00 dicht
  });
});
