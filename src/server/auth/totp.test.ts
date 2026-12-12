import { describe, expect, it } from "vitest";
import { base32Decode, base32Encode, hashRecovery, hotp, newRecoveryCodes, newSecret, openSecret, sealSecret, stepAt, verifyTotp } from "./totp";

describe("TOTP", () => {
  it("RFC 6238-testvector (SHA-1)", () => {
    const secret = Buffer.from("12345678901234567890");
    expect(hotp(secret, stepAt(59_000), 8)).toBe("94287082");
    expect(hotp(secret, stepAt(1111111109_000), 8)).toBe("07081804");
    expect(base32Decode(base32Encode(secret)).equals(secret)).toBe(true);
  });
  it("code klopt, ±30 s mag, hergebruik niet", () => {
    const s = newSecret();
    const now = 1_765_000_000_000;
    const code = hotp(base32Decode(s), stepAt(now));
    const step = verifyTotp(s, code, null, now);
    expect(step).toBe(stepAt(now));
    expect(verifyTotp(s, code, null, now + 30_000)).not.toBeNull();
    expect(verifyTotp(s, code, null, now + 90_000)).toBeNull();
    expect(verifyTotp(s, code, step, now)).toBeNull();
    expect(verifyTotp(s, "12345", null, now)).toBeNull();
  });
  it("herstelcodes en versleuteling", () => {
    const codes = newRecoveryCodes();
    expect(new Set(codes).size).toBe(10);
    expect(hashRecovery(codes[0].toUpperCase().replace("-", " "))).toBe(hashRecovery(codes[0]));
    expect(openSecret(sealSecret("ABC"))).toBe("ABC");
    process.env.TOTP_KEY = "test-sleutel";
    const sealed = sealSecret("JBSWY3DPEHPK3PXP");
    expect(sealed.startsWith("e:")).toBe(true);
    expect(openSecret(sealed)).toBe("JBSWY3DPEHPK3PXP");
    delete process.env.TOTP_KEY;
  });
});
