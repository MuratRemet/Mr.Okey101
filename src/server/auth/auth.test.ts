import { describe, expect, it } from "vitest";
import { DUMMY_PASSWORD_HASH, hashPassword, hashToken, newToken, verifyPassword } from "./crypto";
import { normalizeEmail, normalizeName, validateEmail, validateName, validatePassword } from "./validation";
import { rateLimit, resetRateLimits } from "./rate-limit";

describe("wachtwoorden", () => {
  it("hash is niet het wachtwoord en klopt alleen met het juiste wachtwoord", async () => {
    const hash = await hashPassword("correct paard batterij");
    expect(hash).not.toContain("correct");
    expect(hash.startsWith("scrypt$")).toBe(true);
    expect(await verifyPassword("correct paard batterij", hash)).toBe(true);
    expect(await verifyPassword("verkeerd wachtwoord!", hash)).toBe(false);
  });

  it("twee keer hetzelfde wachtwoord geeft verschillende hashes (salt)", async () => {
    expect(await hashPassword("hetzelfde-wachtwoord")).not.toBe(await hashPassword("hetzelfde-wachtwoord"));
  });

  it("dummy-hash en kapotte hashes geven nooit toegang", async () => {
    expect(await verifyPassword("wat dan ook", DUMMY_PASSWORD_HASH)).toBe(false);
    expect(await verifyPassword("x", "geen-geldige-hash")).toBe(false);
  });
});

describe("tokens", () => {
  it("zijn lang, uniek en worden gehasht opgeslagen", () => {
    const a = newToken();
    expect(a.length).toBeGreaterThanOrEqual(43);
    expect(newToken()).not.toBe(a);
    expect(hashToken(a)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashToken(a)).toBe(hashToken(a));
  });
});

describe("invoercontrole", () => {
  it("e-mail", () => {
    expect(normalizeEmail("  Murat@Example.COM ")).toBe("murat@example.com");
    expect(validateEmail("murat@example.com")).toBeNull();
    expect(validateEmail("murat@")).toBe("emailInvalid");
    expect(validateEmail("geen adres")).toBe("emailInvalid");
  });
  it("wachtwoord", () => {
    expect(validatePassword("kort")).toBe("passwordTooShort");
    expect(validatePassword("1234567890")).toBe("passwordTooCommon");
    expect(validatePassword("x".repeat(201))).toBe("passwordTooLong");
    expect(validatePassword("okey-aan-tafel-7")).toBeNull();
  });
  it("naam: letters uit alle talen, geen opmaak", () => {
    expect(validateName(normalizeName("  Şükrü   Öztürk "))).toBeNull();
    expect(validateName("Jan-Willem O'Neil")).toBeNull();
    expect(validateName("A")).toBe("nameInvalid");
    expect(validateName("<script>")).toBe("nameInvalid");
  });
});

describe("pogingen beperken", () => {
  it("blokkeert na de limiet", () => {
    resetRateLimits();
    for (let i = 0; i < 3; i++) expect(rateLimit("test", 3, 60_000)).toBe(true);
    expect(rateLimit("test", 3, 60_000)).toBe(false);
    expect(rateLimit("ander", 3, 60_000)).toBe(true);
  });
});

import { adminEmails, isPlatformAdmin } from "./admin";
describe("platformbeheerder", () => {
  it("lijst uit de omgevingsvariabele", () => {
    expect([...adminEmails(" Murat@Example.com, ,ander@x.nl ")]).toEqual(["murat@example.com", "ander@x.nl"]);
  });
  it("alleen met bevestigd e-mailadres", () => {
    const list = "murat@example.com";
    expect(isPlatformAdmin({ email: "MURAT@example.com", emailVerified: true, dbFlag: false }, list)).toBe(true);
    expect(isPlatformAdmin({ email: "murat@example.com", emailVerified: false, dbFlag: false }, list)).toBe(false);
    expect(isPlatformAdmin({ email: "iemand@example.com", emailVerified: true, dbFlag: false }, list)).toBe(false);
    expect(isPlatformAdmin({ email: "iemand@example.com", emailVerified: true, dbFlag: true }, "")).toBe(true);
    expect(isPlatformAdmin({ email: "iemand@example.com", emailVerified: false, dbFlag: true }, "")).toBe(false);
  });
});
