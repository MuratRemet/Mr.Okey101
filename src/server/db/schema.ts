// OQTime databaseschema (MySQL/MariaDB bij Hostinger), Fase 1 MVP.
// Uitleg per tabel: docs/DATABASE_SCHEMA.md. Na een wijziging: `npm run db:generate` (maakt een nieuwe migratie).
//
// Uitgangspunten:
// - Fysieke tafel (venue_tables), tafelsessie (table_sessions) en spel (game_sessions) zijn aparte dingen.
// - Niets wordt hard verwijderd: sessies krijgen een eindstatus, handen krijgen revisies.
// - Elke tabel met bedrijfsdata heeft business_id, zodat de server altijd per zaak kan filteren.
// - Id's zijn UUID's (in de app gemaakt), QR-codes zijn lange willekeurige codes (niet te raden).

import { sql } from "drizzle-orm";
import {
  customType,
  longtext,
  boolean,
  datetime,
  index,
  int,
  json,
  mysqlEnum,
  mysqlTable,
  text,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";
import type { HandInput, HandResult, RuleSet101 } from "../game-engine/types";

const id = () => varchar("id", { length: 36 }).primaryKey();
const ref = (name: string) => varchar(name, { length: 36 });
const createdAt = () => datetime("created_at", { mode: "date", fsp: 3 }).notNull().default(sql`CURRENT_TIMESTAMP(3)`);
const updatedAt = () =>
  datetime("updated_at", { mode: "date", fsp: 3 })
    .notNull()
    .default(sql`CURRENT_TIMESTAMP(3)`)
    .$onUpdate(() => new Date());
const at = (name: string) => datetime(name, { mode: "date", fsp: 3 });

// ── Gebruikers en inloggen ──────────────────────────────────────────────

export const users = mysqlTable(
  "users",
  {
    id: id(),
    email: varchar("email", { length: 254 }).notNull(),
    emailVerifiedAt: at("email_verified_at"),
    passwordHash: varchar("password_hash", { length: 255 }).notNull(),
    displayName: varchar("display_name", { length: 60 }).notNull(),
    locale: varchar("locale", { length: 5 }).notNull().default("nl"),
    avatarUrl: varchar("avatar_url", { length: 500 }),
    isPlatformAdmin: boolean("is_platform_admin").notNull().default(false),
    /** Tweestapsverificatie: geheim (versleuteld als TOTP_KEY is ingesteld), aan sinds, laatst gebruikte stap, hashes van herstelcodes. */
    totpSecret: varchar("totp_secret", { length: 200 }),
    totpEnabledAt: at("totp_enabled_at"),
    totpLastStep: int("totp_last_step"),
    totpRecovery: json("totp_recovery").$type<string[]>(),
    /** Geblokkeerd door een platformbeheerder: kan niet inloggen, bestaande sessies vervallen. */
    blockedAt: at("blocked_at"),
    blockedReason: varchar("blocked_reason", { length: 200 }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: at("deleted_at"),
  },
  (t) => [uniqueIndex("users_email_uq").on(t.email)],
);

export const userSessions = mysqlTable(
  "user_sessions",
  {
    id: id(),
    userId: ref("user_id").notNull().references(() => users.id),
    /** Alleen een hash van het sessietoken wordt bewaard, nooit het token zelf. */
    tokenHash: varchar("token_hash", { length: 64 }).notNull(),
    expiresAt: at("expires_at").notNull(),
    userAgent: varchar("user_agent", { length: 255 }),
    /** Moment waarop in deze sessie de tweede stap (code) is gedaan. */
    mfaAt: at("mfa_at"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("user_sessions_token_uq").on(t.tokenHash), index("user_sessions_user_idx").on(t.userId)],
);

/** Eenmalige links per e-mail: e-mailadres bevestigen of wachtwoord herstellen. Alleen de hash wordt bewaard. */
export const authTokens = mysqlTable(
  "auth_tokens",
  {
    id: id(),
    userId: ref("user_id").notNull().references(() => users.id),
    purpose: mysqlEnum("purpose", ["verify_email", "reset_password"]).notNull(),
    tokenHash: varchar("token_hash", { length: 64 }).notNull(),
    expiresAt: at("expires_at").notNull(),
    usedAt: at("used_at"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("auth_tokens_hash_uq").on(t.tokenHash), index("auth_tokens_user_idx").on(t.userId, t.purpose)],
);

// ── Horeca ─────────────────────────────────────────────────────────────

export const businesses = mysqlTable("businesses", {
  id: id(),
  name: varchar("name", { length: 120 }).notNull(),
  country: varchar("country", { length: 2 }).notNull().default("NL"),
  currency: varchar("currency", { length: 3 }).notNull().default("EUR"),
  defaultLocale: varchar("default_locale", { length: 5 }).notNull().default("nl"),
  timezone: varchar("timezone", { length: 64 }).notNull().default("Europe/Amsterdam"),
  /** Instellingen die per zaak verschillen, zoals de reactietijd bij overname. */
  settings: json("settings").$type<BusinessSettings>(),
  status: mysqlEnum("status", ["active", "suspended"]).notNull().default("active"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export interface BusinessSettings {
  takeoverInactivityMinutes?: number; // standaard 10
  takeoverResponseMinutes?: number; // standaard 10
  waitingSessionExpiryMinutes?: number; // standaard 15
  defaultRuleSetId?: string;
  /** Eigen regels voor 101 in teams (zie sanitizeRuleSet101). Ontbreekt = standaardregels. */
  rules101?: RuleSet101;
  /** Moet een medespeler elke hand bevestigen voordat de volgende hand kan? Standaard nee. */
  scoreConfirmationRequired?: boolean;
  /** Rekenhulp tijdens het spel tonen? Standaard ja (uitzetten bijv. bij toernooien). */
  calculatorEnabled?: boolean;
  /** Camera-herkenning in de rekenhulp toestaan? Standaard ja (werkt alleen als de beeldherkenning is ingesteld). */
  cameraEnabled?: boolean;
  /** Bestellen aan tafel aan? Standaard uit: de zaak zet het zelf aan zodra de menukaart klaar is. */
  ordersEnabled?: boolean;
  /** Reserveringen: aan/uit, openingstijden en regels (zie src/server/reservations/slots.ts). */
  reservations?: import("../reservations/slots").ReservationSettings;
  /** Spaarprogramma: punten per spel/euro/toernooi (zie src/server/loyalty/rules.ts). */
  loyalty?: import("../loyalty/rules").LoyaltySettings;
  /** Openbaar profiel voor de gids (zie src/server/venues/profile.ts). */
  profile?: import("../venues/profile").VenueProfile;
}

export const memberRoles = ["owner", "manager", "service", "kitchen", "cashier", "tournament"] as const;
export type MemberRole = (typeof memberRoles)[number];

export const businessMembers = mysqlTable(
  "business_members",
  {
    id: id(),
    businessId: ref("business_id").notNull().references(() => businesses.id),
    userId: ref("user_id").notNull().references(() => users.id),
    role: mysqlEnum("role", memberRoles).notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("business_members_uq").on(t.businessId, t.userId), index("business_members_user_idx").on(t.userId)],
);

/** Uitnodiging voor een medewerker. Alleen de SHA-256-hash van de link-token wordt opgeslagen. */
export const businessInvites = mysqlTable(
  "business_invites",
  {
    id: id(),
    businessId: ref("business_id").notNull().references(() => businesses.id),
    email: varchar("email", { length: 254 }).notNull(),
    role: mysqlEnum("role", memberRoles).notNull(),
    tokenHash: varchar("token_hash", { length: 64 }).notNull(),
    invitedBy: ref("invited_by").notNull().references(() => users.id),
    expiresAt: at("expires_at").notNull(),
    acceptedAt: at("accepted_at"),
    acceptedBy: ref("accepted_by").references(() => users.id),
    revokedAt: at("revoked_at"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("business_invites_hash_uq").on(t.tokenHash), index("business_invites_business_idx").on(t.businessId)],
);

export const locations = mysqlTable(
  "locations",
  {
    id: id(),
    businessId: ref("business_id").notNull().references(() => businesses.id),
    name: varchar("name", { length: 120 }).notNull(),
    address: varchar("address", { length: 200 }),
    city: varchar("city", { length: 80 }),
    country: varchar("country", { length: 2 }).notNull().default("NL"),
    timezone: varchar("timezone", { length: 64 }).notNull().default("Europe/Amsterdam"),
    createdAt: createdAt(),
    archivedAt: at("archived_at"),
  },
  (t) => [index("locations_business_idx").on(t.businessId)],
);

// ── Tafels en QR ───────────────────────────────────────────────────────

/** De fysieke tafel. Of er gespeeld wordt, staat in table_sessions. */
export const venueTables = mysqlTable(
  "venue_tables",
  {
    id: id(),
    businessId: ref("business_id").notNull().references(() => businesses.id),
    locationId: ref("location_id").notNull().references(() => locations.id),
    label: varchar("label", { length: 20 }).notNull(), // bijv. "7" of "Terras 2"
    seats: int("seats").notNull().default(4),
    blocked: boolean("blocked").notNull().default(false),
    createdAt: createdAt(),
    archivedAt: at("archived_at"),
  },
  (t) => [index("venue_tables_location_idx").on(t.locationId), uniqueIndex("venue_tables_label_uq").on(t.locationId, t.label)],
);

export const tableQrCodes = mysqlTable(
  "table_qr_codes",
  {
    id: id(),
    businessId: ref("business_id").notNull().references(() => businesses.id),
    tableId: ref("table_id").notNull().references(() => venueTables.id),
    /** Staat in de URL: oqtime.com/t/<code>. Willekeurig, minimaal 22 tekens. */
    code: varchar("code", { length: 32 }).notNull(),
    active: boolean("active").notNull().default(true),
    createdAt: createdAt(),
    revokedAt: at("revoked_at"),
    revokedBy: ref("revoked_by").references(() => users.id),
  },
  (t) => [uniqueIndex("table_qr_codes_code_uq").on(t.code), index("table_qr_codes_table_idx").on(t.tableId)],
);

// ── Tafelsessies (wie zit er aan tafel) ────────────────────────────────

export const tableSessionStatuses = ["waiting", "playing", "ended", "taken_over", "released", "expired"] as const;

export const tableSessions = mysqlTable(
  "table_sessions",
  {
    id: id(),
    businessId: ref("business_id").notNull().references(() => businesses.id),
    tableId: ref("table_id").notNull().references(() => venueTables.id),
    status: mysqlEnum("status", tableSessionStatuses).notNull().default("waiting"),
    hostParticipantId: ref("host_participant_id"),
    startedAt: at("started_at"),
    endedAt: at("ended_at"),
    lastActivityAt: at("last_activity_at").notNull().default(sql`CURRENT_TIMESTAMP(3)`),
    endReason: varchar("end_reason", { length: 200 }),
    endedBy: ref("ended_by").references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [index("table_sessions_table_status_idx").on(t.tableId, t.status), index("table_sessions_business_idx").on(t.businessId)],
);

/** Deelnemers en deelnameverzoeken in één tabel: status "pending" = verzoek. */
export const sessionParticipants = mysqlTable(
  "session_participants",
  {
    id: id(),
    tableSessionId: ref("table_session_id").notNull().references(() => tableSessions.id),
    userId: ref("user_id").references(() => users.id),
    guestName: varchar("guest_name", { length: 40 }),
    /** Gasten zonder account: hash van het gast-cookie, zodat alleen dat toestel als deze deelnemer telt. */
    guestTokenHash: varchar("guest_token_hash", { length: 64 }),
    /** Naam zoals aan tafel getoond (accountnaam of gastnaam). */
    displayName: varchar("display_name", { length: 40 }).notNull().default(""),
    status: mysqlEnum("status", ["pending", "accepted", "rejected", "left"]).notNull().default("pending"),
    lastSeenAt: at("last_seen_at"),
    team: varchar("team", { length: 8 }),
    seat: int("seat"),
    requestedAt: createdAt(),
    decidedAt: at("decided_at"),
    decidedBy: ref("decided_by"),
  },
  (t) => [
    index("session_participants_session_idx").on(t.tableSessionId),
    index("session_participants_user_idx").on(t.userId),
    index("session_participants_guest_idx").on(t.guestTokenHash),
  ],
);

export const takeoverRequests = mysqlTable(
  "takeover_requests",
  {
    id: id(),
    tableSessionId: ref("table_session_id").notNull().references(() => tableSessions.id),
    requestedBy: ref("requested_by").references(() => users.id),
    requesterGuestHash: varchar("requester_guest_hash", { length: 64 }),
    requesterName: varchar("requester_name", { length: 40 }).notNull().default(""),
    status: mysqlEnum("status", ["open", "still_playing", "approved", "staff_decided", "expired"]).notNull().default("open"),
    respondBy: at("respond_by").notNull(),
    resolvedAt: at("resolved_at"),
    resolvedBy: ref("resolved_by"),
    createdAt: createdAt(),
  },
  (t) => [index("takeover_requests_session_idx").on(t.tableSessionId)],
);

// ── Spellen en scores ──────────────────────────────────────────────────

export const gameSessions = mysqlTable(
  "game_sessions",
  {
    id: id(),
    businessId: ref("business_id").notNull().references(() => businesses.id),
    tableSessionId: ref("table_session_id").notNull().references(() => tableSessions.id),
    gameType: mysqlEnum("game_type", ["okey", "okey101"]).notNull(),
    mode: mysqlEnum("mode", ["solo", "teams"]).notNull(),
    /** Kopie van de regels zoals ze bij de start golden; latere regelwijzigingen veranderen oude uitslagen niet. */
    ruleSetId: varchar("rule_set_id", { length: 64 }).notNull(),
    ruleSetVersion: int("rule_set_version").notNull(),
    rules: json("rules").$type<RuleSet101>().notNull(),
    status: mysqlEnum("status", ["active", "finished", "abandoned"]).notNull().default("active"),
    /** Wie mag handen invoeren en wijzigen: iedere speler, of alleen de host (de rest kijkt live mee). */
    scoreEntry: mysqlEnum("score_entry", ["everyone", "host"]).notNull().default("everyone"),
    startedAt: createdAt(),
    endedAt: at("ended_at"),
  },
  (t) => [index("game_sessions_table_session_idx").on(t.tableSessionId), index("game_sessions_business_idx").on(t.businessId)],
);

export const gamePlayers = mysqlTable(
  "game_players",
  {
    id: id(),
    gameSessionId: ref("game_session_id").notNull().references(() => gameSessions.id),
    participantId: ref("participant_id").notNull().references(() => sessionParticipants.id),
    teamId: varchar("team_id", { length: 8 }).notNull(),
    seat: int("seat").notNull(),
  },
  (t) => [uniqueIndex("game_players_seat_uq").on(t.gameSessionId, t.seat)],
);

export const gameHands = mysqlTable(
  "game_hands",
  {
    id: id(),
    gameSessionId: ref("game_session_id").notNull().references(() => gameSessions.id),
    matchNo: int("match_no").notNull(),
    handNo: int("hand_no").notNull(),
    input: json("input").$type<HandInput>().notNull(),
    result: json("result").$type<HandResult>().notNull(),
    /** Wordt bij elke correctie verhoogd; voorkomt dat twee gelijktijdige wijzigingen elkaar overschrijven. */
    revision: int("revision").notNull().default(1),
    enteredBy: ref("entered_by").notNull(),
    confirmedBy: ref("confirmed_by"),
    confirmedAt: at("confirmed_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("game_hands_uq").on(t.gameSessionId, t.matchNo, t.handNo)],
);

export const handRevisions = mysqlTable(
  "hand_revisions",
  {
    id: id(),
    gameHandId: ref("game_hand_id").notNull().references(() => gameHands.id),
    revision: int("revision").notNull(),
    input: json("input").$type<HandInput>().notNull(),
    changedBy: ref("changed_by").notNull(),
    reason: varchar("reason", { length: 200 }),
    changedAt: createdAt(),
  },
  (t) => [index("hand_revisions_hand_idx").on(t.gameHandId)],
);

export const gameResults = mysqlTable("game_results", {
  id: id(),
  gameSessionId: ref("game_session_id").notNull().references(() => gameSessions.id).unique(),
  winnerTeamId: varchar("winner_team_id", { length: 8 }),
  totals: json("totals").$type<Record<string, number>>().notNull(),
  finishedAt: createdAt(),
});

// ── Auditlog ───────────────────────────────────────────────────────────

export const auditLogs = mysqlTable(
  "audit_logs",
  {
    id: id(),
    businessId: ref("business_id"),
    actorUserId: ref("actor_user_id"),
    action: varchar("action", { length: 64 }).notNull(), // bijv. "table.release"
    entityType: varchar("entity_type", { length: 40 }).notNull(),
    entityId: varchar("entity_id", { length: 36 }),
    reason: text("reason"),
    data: json("data"),
    createdAt: createdAt(),
  },
  (t) => [index("audit_logs_business_idx").on(t.businessId, t.createdAt), index("audit_logs_entity_idx").on(t.entityType, t.entityId)],
);

// ── Leerdata voor de camera-herkenning (alleen platformbeheer) ─────────

/** Eén gelabelde foto: Murat geeft per steen kleur en getal aan. Wordt gebruikt om de herkenning te leren. */
export interface VisionLabel {
  /** Vak om het getal, in pixels van de opgeslagen (verkleinde) foto. */
  box: [number, number, number, number];
  kind: "tile" | "fake" | "none";
  color?: "red" | "yellow" | "blue" | "black";
  number?: number;
  /** Vormkenmerk van het cijfer (24×24 zwart/wit, base64) en inktkleur, voor het leren. */
  feat?: string;
  rgb?: [number, number, number];
  tileType?: "white" | "yellow";
}
export const visionSamples = mysqlTable(
  "vision_samples",
  {
    id: id(),
    /** Leeg bij een bijdrage van een speler zonder account. */
    createdBy: ref("created_by").references(() => users.id),
    /** approved = telt mee voor het leren; pending = door een speler gedeeld, wacht op controle door beheer. */
    status: mysqlEnum("status", ["approved", "pending"]).notNull().default("approved"),
    source: varchar("source", { length: 16 }).notNull().default("admin"),
    /** Verkleinde foto als JPEG in base64 (max ±1400 px). */
    image: longtext("image").notNull(),
    width: int("width").notNull(),
    height: int("height").notNull(),
    labels: json("labels").$type<VisionLabel[]>().notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("vision_samples_created_idx").on(t.createdAt)],
);

// ── Fase 2: menukaart, bestellingen en rekeningen ──────────────────────
// Strikt gescheiden (Master Prompt): tafel ≠ tafelsessie ≠ bestelling ≠ rekening.

export const menuCategories = mysqlTable(
  "menu_categories",
  {
    id: id(),
    businessId: ref("business_id").notNull().references(() => businesses.id),
    name: varchar("name", { length: 60 }).notNull(),
    sort: int("sort").notNull().default(0),
    createdAt: createdAt(),
    archivedAt: at("archived_at"),
  },
  (t) => [index("menu_categories_business_idx").on(t.businessId)],
);

export const menuItems = mysqlTable(
  "menu_items",
  {
    id: id(),
    businessId: ref("business_id").notNull().references(() => businesses.id),
    categoryId: ref("category_id").notNull().references(() => menuCategories.id),
    name: varchar("name", { length: 80 }).notNull(),
    description: varchar("description", { length: 200 }),
    /** Prijs in centen (geen afrondingsfouten). */
    priceCents: int("price_cents").notNull(),
    available: boolean("available").notNull().default(true),
    sort: int("sort").notNull().default(0),
    createdAt: createdAt(),
    archivedAt: at("archived_at"),
  },
  (t) => [index("menu_items_business_idx").on(t.businessId), index("menu_items_category_idx").on(t.categoryId)],
);

export const bills = mysqlTable(
  "bills",
  {
    id: id(),
    businessId: ref("business_id").notNull().references(() => businesses.id),
    tableId: ref("table_id").notNull().references(() => venueTables.id),
    totalCents: int("total_cents").notNull(),
    currency: varchar("currency", { length: 3 }).notNull(),
    /** Voorlopig alleen afrekenen bij de kassa/bediening; online betalen volgt later. */
    method: mysqlEnum("method", ["counter"]).notNull().default("counter"),
    settledBy: ref("settled_by").notNull().references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [index("bills_business_idx").on(t.businessId, t.createdAt)],
);

export const orders = mysqlTable(
  "orders",
  {
    id: id(),
    businessId: ref("business_id").notNull().references(() => businesses.id),
    tableId: ref("table_id").notNull().references(() => venueTables.id),
    /** De tafelsessie op het moment van bestellen (mag leeg zijn: je kunt ook bestellen zonder spel). */
    tableSessionId: ref("table_session_id").references(() => tableSessions.id),
    userId: ref("user_id").notNull().references(() => users.id),
    customerName: varchar("customer_name", { length: 40 }).notNull(),
    status: mysqlEnum("status", ["placed", "preparing", "served", "cancelled"]).notNull().default("placed"),
    note: varchar("note", { length: 200 }),
    totalCents: int("total_cents").notNull(),
    billId: ref("bill_id").references(() => bills.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("orders_business_idx").on(t.businessId, t.createdAt), index("orders_table_idx").on(t.tableId, t.billId), index("orders_user_idx").on(t.userId)],
);

export const orderItems = mysqlTable(
  "order_items",
  {
    id: id(),
    orderId: ref("order_id").notNull().references(() => orders.id),
    menuItemId: ref("menu_item_id").notNull().references(() => menuItems.id),
    /** Naam en prijs zoals ze waren bij het bestellen (latere prijswijzigingen veranderen oude bestellingen niet). */
    name: varchar("name", { length: 80 }).notNull(),
    unitPriceCents: int("unit_price_cents").notNull(),
    quantity: int("quantity").notNull(),
  },
  (t) => [index("order_items_order_idx").on(t.orderId)],
);

// ── Reserveringen (Fase 3) ─────────────────────────────────────────────

export const reservationStatuses = ["requested", "confirmed", "declined", "cancelled", "no_show", "seated"] as const;

/** Een gereserveerde tafel voor een tijdvak. Los van tafelsessies: wie echt aan tafel zit, staat in table_sessions. */
export const reservations = mysqlTable(
  "reservations",
  {
    id: id(),
    businessId: ref("business_id").notNull().references(() => businesses.id),
    tableId: ref("table_id").references(() => venueTables.id),
    /** Online geboekt door een gebruiker; leeg bij een telefonische reservering door de zaak. */
    userId: ref("user_id").references(() => users.id),
    name: varchar("name", { length: 60 }).notNull(),
    phone: varchar("phone", { length: 30 }),
    partySize: int("party_size").notNull(),
    startAt: at("start_at").notNull(),
    endAt: at("end_at").notNull(),
    status: mysqlEnum("status", reservationStatuses).notNull(),
    source: mysqlEnum("source", ["online", "staff"]).notNull(),
    note: varchar("note", { length: 200 }),
    createdBy: ref("created_by").references(() => users.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("reservations_business_time_idx").on(t.businessId, t.startAt),
    index("reservations_table_time_idx").on(t.tableId, t.startAt),
    index("reservations_user_idx").on(t.userId),
  ],
);

// ── Toernooien (Fase 4) ────────────────────────────────────────────────

export interface TournamentSettings {
  pointsWin: number;
  pointsDraw: number;
  pointsLoss: number;
  /** 101: laagste score wint (voor saldo en het invoerformulier). */
  lowestWins: boolean;
  /** Mogen spelers zich zelf inschrijven via de link? */
  selfRegister: boolean;
}

export const tournaments = mysqlTable(
  "tournaments",
  {
    id: id(),
    businessId: ref("business_id").notNull().references(() => businesses.id),
    name: varchar("name", { length: 80 }).notNull(),
    format: mysqlEnum("format", ["knockout", "league"]).notNull(),
    /** 1 = individueel, 2 = paren (101 in teams). */
    teamSize: int("team_size").notNull().default(2),
    status: mysqlEnum("status", ["draft", "open", "running", "finished", "cancelled"]).notNull().default("draft"),
    startsAt: at("starts_at"),
    maxEntries: int("max_entries").notNull().default(16),
    /** Vrije tekst: inleg, prijzen, huisregels. OQTime regelt zelf geen geld. */
    info: varchar("info", { length: 500 }),
    settings: json("settings").$type<TournamentSettings>(),
    createdBy: ref("created_by").references(() => users.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("tournaments_business_idx").on(t.businessId, t.createdAt)],
);

export const tournamentEntries = mysqlTable(
  "tournament_entries",
  {
    id: id(),
    tournamentId: ref("tournament_id").notNull().references(() => tournaments.id),
    /** Teamnaam of spelersnaam. */
    name: varchar("name", { length: 60 }).notNull(),
    /** Namen van de spelers (bij paren twee). */
    players: json("players").$type<string[]>().notNull(),
    /** Wie zich online heeft ingeschreven (leeg als de zaak het deed). */
    userId: ref("user_id").references(() => users.id),
    status: mysqlEnum("status", ["active", "withdrawn"]).notNull().default("active"),
    createdAt: createdAt(),
  },
  (t) => [index("tournament_entries_t_idx").on(t.tournamentId), index("tournament_entries_user_idx").on(t.userId)],
);

export const tournamentMatches = mysqlTable(
  "tournament_matches",
  {
    id: id(),
    tournamentId: ref("tournament_id").notNull().references(() => tournaments.id),
    round: int("round").notNull(),
    position: int("position").notNull(),
    entryA: ref("entry_a").references(() => tournamentEntries.id),
    entryB: ref("entry_b").references(() => tournamentEntries.id),
    scoreA: int("score_a"),
    scoreB: int("score_b"),
    winner: ref("winner").references(() => tournamentEntries.id),
    status: mysqlEnum("status", ["pending", "done", "bye"]).notNull().default("pending"),
    /** Aan welke tafel gespeeld wordt (vrije tekst, bijv. '3'). */
    tableLabel: varchar("table_label", { length: 20 }),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("tournament_matches_slot_uq").on(t.tournamentId, t.round, t.position)],
);

// ── Loyaliteit / sparen (Fase 4) ───────────────────────────────────────

/** Beloningen die een zaak aanbiedt (bijv. 'Gratis thee' voor 100 punten). */
export const loyaltyRewards = mysqlTable(
  "loyalty_rewards",
  {
    id: id(),
    businessId: ref("business_id").notNull().references(() => businesses.id),
    name: varchar("name", { length: 80 }).notNull(),
    pointsCost: int("points_cost").notNull(),
    active: boolean("active").notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [index("loyalty_rewards_business_idx").on(t.businessId)],
);

/** Puntenboekhouding: elke regel is plus of min. Saldo = som. Verdienen is per bron maar één keer mogelijk (uniek). */
export const loyaltyLedger = mysqlTable(
  "loyalty_ledger",
  {
    id: id(),
    businessId: ref("business_id").notNull().references(() => businesses.id),
    userId: ref("user_id").notNull().references(() => users.id),
    points: int("points").notNull(),
    reason: mysqlEnum("reason", ["game", "win", "order", "tournament", "redeem", "adjust"]).notNull(),
    /** Id van het spel, de rekening, het toernooi of de beloning. Leeg bij handmatige correctie. */
    refId: varchar("ref_id", { length: 36 }),
    note: varchar("note", { length: 120 }),
    createdBy: ref("created_by").references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [
    index("loyalty_ledger_user_idx").on(t.businessId, t.userId, t.createdAt),
    uniqueIndex("loyalty_ledger_earn_uq").on(t.businessId, t.userId, t.reason, t.refId),
  ],
);

// ── Foto's van een zaak (profiel) ──────────────────────────────────────

/** Binaire afbeelding in de database (MEDIUMBLOB, max. 16 MB; wij houden het onder 1 MB). Zo overleven foto's een nieuwe deploy. */
const mediumBlob = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => "mediumblob",
});

export const venuePhotos = mysqlTable(
  "venue_photos",
  {
    id: id(),
    businessId: ref("business_id").notNull().references(() => businesses.id),
    kind: mysqlEnum("kind", ["logo", "photo"]).notNull(),
    mime: varchar("mime", { length: 20 }).notNull(),
    width: int("width").notNull(),
    height: int("height").notNull(),
    bytes: int("bytes").notNull(),
    data: mediumBlob("data").notNull(),
    sort: int("sort").notNull().default(0),
    createdBy: ref("created_by").references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [index("venue_photos_business_idx").on(t.businessId, t.kind, t.sort)],
);

