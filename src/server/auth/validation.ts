// Invoercontrole voor accounts. Wordt altijd op de server uitgevoerd.

export type FieldError = "emailInvalid" | "passwordTooShort" | "passwordTooLong" | "passwordTooCommon" | "nameInvalid";

export const PASSWORD_MIN = 10;
export const PASSWORD_MAX = 200;

const COMMON = new Set([
  "1234567890",
  "12345678910",
  "123456789a",
  "qwertyuiop",
  "wachtwoord1",
  "password12",
  "password123",
  "1q2w3e4r5t",
  "aaaaaaaaaa",
  "okey101okey",
]);

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function validateEmail(email: string): FieldError | null {
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return "emailInvalid";
  return null;
}

export function validatePassword(password: string): FieldError | null {
  if (password.length < PASSWORD_MIN) return "passwordTooShort";
  if (password.length > PASSWORD_MAX) return "passwordTooLong";
  if (COMMON.has(password.toLowerCase())) return "passwordTooCommon";
  return null;
}

export function normalizeName(raw: string): string {
  return raw.replace(/\s+/g, " ").trim();
}

export function validateName(name: string): FieldError | null {
  if (name.length < 2 || name.length > 40) return "nameInvalid";
  // Geen opmaak- of stuurtekens; letters uit alle talen, cijfers, spatie en - . ' zijn toegestaan.
  if (!/^[\p{L}\p{N} .'-]+$/u.test(name)) return "nameInvalid";
  return null;
}
