// Wie is platformbeheerder (Super Admin)?
// 1. Een gebruiker met is_platform_admin = 1 in de database, of
// 2. een bevestigd e-mailadres dat in de omgevingsvariabele PLATFORM_ADMIN_EMAILS staat (komma-gescheiden).
// Optie 2 staat bij Hostinger, niet in GitHub, en is dus snel in te trekken.

export function adminEmails(raw = process.env.PLATFORM_ADMIN_EMAILS ?? ""): Set<string> {
  return new Set(
    raw
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter((e) => e.includes("@")),
  );
}

export function isPlatformAdmin(user: { email: string; emailVerified: boolean; dbFlag: boolean }, raw?: string): boolean {
  // Altijd een bevestigd e-mailadres vereist: anders kan iemand zich aanmelden met jouw adres en beheerder worden.
  if (!user.emailVerified) return false;
  return user.dbFlag || adminEmails(raw).has(user.email.toLowerCase());
}
