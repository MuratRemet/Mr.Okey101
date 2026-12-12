// Tweestapsverificatie (TOTP, RFC 6238): de 6-cijferige code uit een app zoals Google Authenticator,
// Microsoft Authenticator of 1Password. Zonder externe dienst en zonder extra pakketten.
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export const STEP_SECONDS = 30;

export function base32Encode(buf: Buffer): string {
  let bits = 0, value = 0, out = "";
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(s: string): Buffer {
  const clean = s.toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = 0, value = 0;
  const out: number[] = [];
  for (const c of clean) {
    value = (value << 5) | B32.indexOf(c);
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

/** Nieuw geheim van 160 bits (aanbevolen lengte voor SHA-1-TOTP). */
export const newSecret = () => base32Encode(randomBytes(20));

export function hotp(secret: Buffer, counter: number, digits = 6): string {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const h = createHmac("sha1", secret).update(msg).digest();
  const o = h[h.length - 1] & 15;
  const n = ((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(n % 10 ** digits).padStart(digits, "0");
}

export const stepAt = (ms = Date.now()) => Math.floor(ms / 1000 / STEP_SECONDS);

/**
 * Controleert een code. Staat één stap (30 s) ervoor of erna toe, voor een klok die iets afwijkt.
 * Geeft de gebruikte stap terug (om hergebruik van dezelfde code te weigeren) of null.
 */
export function verifyTotp(secretB32: string, code: string, lastStep: number | null, now = Date.now()): number | null {
  const c = code.replace(/\s/g, "");
  if (!/^\d{6}$/.test(c)) return null;
  const secret = base32Decode(secretB32);
  const cur = stepAt(now);
  for (const s of [cur, cur - 1, cur + 1]) {
    if (lastStep !== null && s <= lastStep) continue;
    if (timingSafeEqual(Buffer.from(hotp(secret, s)), Buffer.from(c))) return s;
  }
  return null;
}

export function otpauthUrl(secretB32: string, account: string, issuer = "OQTime") {
  const label = encodeURIComponent(`${issuer}:${account}`);
  return `otpauth://totp/${label}?secret=${secretB32}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=${STEP_SECONDS}`;
}

// ── Herstelcodes: voor als je telefoon kwijt is. Alleen de hash wordt bewaard, elke code werkt één keer. ──

export function newRecoveryCodes(n = 10): string[] {
  return Array.from({ length: n }, () => {
    const s = base32Encode(randomBytes(8)).slice(0, 10).toLowerCase();
    return `${s.slice(0, 5)}-${s.slice(5)}`;
  });
}
const normRecovery = (c: string) => c.toLowerCase().replace(/[^a-z2-7]/g, "");
export const hashRecovery = (c: string) => createHash("sha256").update(normRecovery(c)).digest("hex");
export const looksLikeRecovery = (c: string) => normRecovery(c).length === 10;

// ── Geheim versleuteld opslaan als TOTP_KEY is ingesteld (bij Hostinger). Zonder sleutel: leesbaar opgeslagen. ──

function key(): Buffer | null {
  const k = process.env.TOTP_KEY?.trim();
  return k ? createHash("sha256").update(k).digest() : null;
}

export function sealSecret(secretB32: string): string {
  const k = key();
  if (!k) return `p:${secretB32}`;
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", k, iv);
  const enc = Buffer.concat([c.update(secretB32, "utf8"), c.final()]);
  return `e:${Buffer.concat([iv, c.getAuthTag(), enc]).toString("base64")}`;
}

export function openSecret(stored: string): string {
  if (stored.startsWith("p:")) return stored.slice(2);
  const k = key();
  if (!stored.startsWith("e:") || !k) throw new Error("TOTP_KEY ontbreekt of klopt niet");
  const raw = Buffer.from(stored.slice(2), "base64");
  const d = createDecipheriv("aes-256-gcm", k, raw.subarray(0, 12));
  d.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString("utf8");
}
