# Databaseschema (Fase 1, MVP)

Database: **MySQL/MariaDB bij Hostinger**. Koppeling: **Drizzle ORM** (zie `DECISIONS.md`, D-006 en D-007).
Het schema staat in `src/server/db/schema.ts`. De migraties (SQL) staan in `drizzle/`.

## Tabellen

| Tabel | Wat erin staat |
| --- | --- |
| `users` | Spelersaccounts: e-mail, wachtwoord-hash, naam, taal, profielfoto, platformbeheerder ja/nee; tweestapsverificatie (`totp_secret`, `totp_enabled_at`, `totp_last_step`, `totp_recovery` = hashes van herstelcodes); `blocked_at`/`blocked_reason` als een beheerder het account blokkeert |
| `user_sessions` | Ingelogde sessies. Alleen een hash van het token wordt bewaard. `mfa_at`: moment van de 2FA-code in deze sessie |
| `businesses` | Horecazaken: naam, land, valuta, taal, tijdzone, instellingen (bijv. reactietijd bij overname) |
| `business_members` | Wie bij welke zaak hoort en met welke rol (eigenaar, manager, bediening, keuken, kassa, toernooi) |
| `locations` | Vestigingen van een zaak |
| `venue_tables` | De **fysieke tafel** (nummer, aantal stoelen, geblokkeerd) |
| `table_qr_codes` | QR-codes per tafel: een willekeurige code, actief of ingetrokken |
| `table_sessions` | **Wie er nu aan tafel zit**: wacht op spelers, spel bezig, beëindigd, overgenomen, vrijgegeven, verlopen |
| `session_participants` | Deelnemers en deelnameverzoeken (status `pending` = verzoek), account of gast (gast: hash van het gast-cookie), naam aan tafel, laatst gezien |
| `takeover_requests` | Verzoeken van een nieuwe groep om de tafel over te nemen (account of gast), reactietermijn en uitkomst |
| `game_sessions` | **Eén spel** (Okey of 101, individueel of teams), met een kopie van de regels zoals ze bij de start golden |
| `game_players` | Welke deelnemer op welke stoel en in welk team zit |
| `game_hands` | Elke ingevoerde hand: invoer, berekende uitslag, revisienummer, wie invoerde en wie bevestigde |
| `hand_revisions` | Geschiedenis van correcties: elke oude versie van een hand |
| `game_results` | Eindstand en winnaar van een spel |
| `audit_logs` | Wie wat deed en waarom, bijv. "tafel vrijgegeven door medewerker" |

## Regels die het schema bewaakt

- Tafel, tafelsessie en spel zijn aparte tabellen. Een tafel vrijgeven sluit een `table_session` af, maar spellen en uitslagen blijven bewaard.
- Rekeningen en bestellingen (Fase 2) worden aparte tabellen en hangen nooit aan een spel.
- Elke tabel met bedrijfsdata heeft `business_id`. De server filtert daar altijd op (tenant-isolatie).
- Een spel bewaart zijn regels als kopie (`game_sessions.rules`). Wordt een regel later aangepast, dan blijven oude uitslagen kloppen.
- Een hand wijzigen verhoogt `revision` en bewaart de oude versie in `hand_revisions`.

## Wijzigen (voor ontwikkelaars)

1. Pas `src/server/db/schema.ts` aan.
2. Voer `npm run db:generate` uit. Er komt een nieuw bestand in `drizzle/`.
3. Commit en push. Bij de volgende start voert de server de migratie automatisch uit (`src/instrumentation.ts` → `src/server/db/migrate.ts`). Handmatig kan ook: `npm run db:migrate`.

## Aanvulling 0.11.0
- `game_sessions.score_entry` (`everyone` | `host`, standaard `everyone`): wie handen mag invoeren.

## Aanvulling 0.13.0
- `business_invites`: uitnodigingen voor medewerkers. `email` (genormaliseerd), `role`, `token_hash` (SHA-256 van de link), `invited_by`, `expires_at`, `accepted_at`/`accepted_by`, `revoked_at`.

## Aanvulling 0.16.0
- `vision_samples`: leerdata voor de camera. `image` (verkleinde JPEG, base64), `width`, `height`, `labels` (JSON: per steen vak, soort tile/fake/none, kleur, getal, vormkenmerk `feat`, inktkleur `rgb`), `created_by`.

## Aanvulling 0.19.0 (Fase 2)
- `menu_categories` (naam, volgorde, archived_at) en `menu_items` (categorie, naam, omschrijving, `price_cents`, `available`, archived_at).
- `orders`: tafel, optioneel tafelsessie, `user_id`, `customer_name`, status (placed/preparing/served/cancelled), opmerking, `total_cents`, `bill_id` (leeg = nog niet afgerekend).
- `order_items`: momentopname van naam en `unit_price_cents`, aantal.
- `bills`: één afrekening per tafel-moment: `total_cents`, valuta, methode (`counter`), `settled_by`.

## Reserveringen (0.27.0)

| Tabel | Wat staat erin |
| --- | --- |
| `reservations` | Zaak, tafel, gast (`user_id`, leeg bij telefonische reservering), naam, telefoon, aantal personen, begin en einde (UTC), status (`requested`, `confirmed`, `declined`, `cancelled`, `no_show`, `seated`), bron (`online`/`staff`), opmerking. Instellingen staan in `businesses.settings.reservations`. |

## Toernooien (0.28.0)

| Tabel | Wat staat erin |
| --- | --- |
| `tournaments` | Zaak, naam, vorm (`knockout`/`league`), teamgrootte (1 of 2), status (`draft`, `open`, `running`, `finished`, `cancelled`), begintijd (UTC), max. deelnemers, info-tekst, instellingen (punten, laagste wint, zelf inschrijven). |
| `tournament_entries` | Deelnemer: team- of spelersnaam, spelersnamen, wie zich online inschreef (`user_id`, leeg als de zaak het deed). |
| `tournament_matches` | Wedstrijd: ronde, positie, kant A en B, scores, winnaar, status (`pending`, `done`, `bye`), tafel. |

## Sparen (0.29.0)

| Tabel | Wat staat erin |
| --- | --- |
| `loyalty_rewards` | Beloningen per zaak: naam, aantal punten, actief ja/nee. |
| `loyalty_ledger` | Puntenregels per zaak en gebruiker: plus of min, reden (`game`, `win`, `order`, `tournament`, `redeem`, `adjust`), bron-id, notitie, wie het deed. Saldo = som. Instellingen in `businesses.settings.loyalty`. |

## Foto's (0.35.0)

| Tabel | Wat staat erin |
| --- | --- |
| `venue_photos` | Logo of foto van een zaak: type, mime, breedte, hoogte, grootte, de afbeelding zelf (MEDIUMBLOB), volgorde. |

