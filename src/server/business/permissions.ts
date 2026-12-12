// Rechten per rol (Role Based Access Control). Pas hier aan wie wat mag; de schermen en acties lezen dit.
// Rollen staan in src/server/db/schema.ts (memberRoles). Zie ook docs/ANALYSE_FASE0.md, onderdeel 7.

import type { MemberRole } from "@/server/db/schema";

export const permissions = [
  "business.view", // dashboard van de zaak bekijken
  "business.edit", // naam, land, valuta en instellingen wijzigen
  "locations.manage", // vestigingen toevoegen, hernoemen, archiveren
  "tables.manage", // tafels toevoegen, hernoemen, archiveren
  "tables.block", // tafel tijdelijk blokkeren of vrijgeven
  "qr.manage", // QR-codes printen, vervangen, intrekken
  "members.manage", // medewerkers en rollen beheren
  "menu.manage", // menukaart en prijzen beheren, bestellen aan/uit
  "orders.handle", // bestellingen zien en de status bijwerken
  "bills.settle", // rekening van een tafel afrekenen
  "reservations.manage", // reserveringen zien, aanmaken, bevestigen, annuleren
  "tournaments.manage", // toernooien aanmaken, deelnemers, schema en uitslagen
  "loyalty.redeem", // klant opzoeken, beloning inwisselen, punten corrigeren
  "analytics.view", // omzet en bedrijfscijfers bekijken en exporteren
] as const;
export type Permission = (typeof permissions)[number];

export const rolePermissions: Record<MemberRole, readonly Permission[]> = {
  owner: permissions,
  manager: ["business.view", "locations.manage", "tables.manage", "tables.block", "qr.manage", "menu.manage", "orders.handle", "bills.settle", "reservations.manage", "tournaments.manage", "loyalty.redeem", "analytics.view"],
  service: ["business.view", "tables.block", "orders.handle", "bills.settle", "reservations.manage", "loyalty.redeem"],
  kitchen: ["business.view", "orders.handle"],
  cashier: ["business.view", "orders.handle", "bills.settle", "loyalty.redeem"],
  tournament: ["business.view", "tournaments.manage"],
};

export function can(role: MemberRole | null | undefined, permission: Permission): boolean {
  return !!role && rolePermissions[role].includes(permission);
}
