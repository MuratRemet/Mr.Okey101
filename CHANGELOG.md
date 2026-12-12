# Changelog

## 0.6.0 · 2026-12-12

- **Zaken, vestigingen, tafels en QR-codes** (backlog C1–C3), in NL/TR/EN:
  - "Mijn zaken" (`/nl/business`): een zaak aanmelden (alleen met een bevestigd e-mailadres). Wie aanmeldt wordt eigenaar; er komt meteen een eerste vestiging bij.
  - Dashboard per zaak: vestigingen toevoegen, tafels toevoegen (bijv. `1-10, Terras 1`, max. 50 tegelijk; bestaande nummers worden overgeslagen), tafels blokkeren/vrijgeven/verwijderen.
  - Elke tafel krijgt automatisch een eigen, niet te raden QR-code. **Nieuwe QR-code** maakt de oude ongeldig.
  - **QR-codes printen**: printvel met één kaart per tafel ("Scan om te spelen" in 3 talen); opslaan als PDF via de printknop.
  - **Tafelpagina** na het scannen (`/t/<code>`): toont zaak en tafel, of dat de tafel geblokkeerd of de code ongeldig is. Een spel starten volgt in de volgende versie.
- Rechten per rol (`src/server/business/permissions.ts`): eigenaar alles; manager tafels/QR/vestigingen; bediening alleen blokkeren/vrijgeven; keuken/kassa/toernooi alleen bekijken. Elke actie wordt op de server gecontroleerd en vastgelegd in het logboek.
- Knoppen "Mijn zaken" op de startpagina en op "Mijn account".
- Getest: 149 automatische tests en 11 browserscenario's (o.a. een ander account ziet de zaak niet, een oude QR werkt niet meer na vervangen).

## 0.5.0 · 2026-12-12

- **Accounts** (backlog B1), in NL/TR/EN:
  - Registreren (`/nl/account/register`), inloggen, uitloggen, en het scherm "Mijn account".
  - E-mailadres bevestigen via een link (24 uur geldig, één keer bruikbaar; bevestigen pas na een tik op de knop).
  - Wachtwoord vergeten en herstellen (link 1 uur geldig; daarna vervallen alle oude sessies).
  - Beveiliging: wachtwoorden met scrypt, alleen hashes van tokens in de database, httpOnly-sessiecookie, beperking van het aantal pogingen, hetzelfde antwoord voor bestaande en onbekende adressen bij "wachtwoord vergeten", en een logboek van alle accountacties.
- E-mail versturen via SMTP (Gmail voorlopig); `/api/health` toont of mail is ingesteld.
- Nieuwe tabel `auth_tokens` (migratie `0001`). Databasetijden zijn nu altijd UTC.
- Knop **Account** rechtsboven op de startpagina.
- Getest: 139 automatische tests, plus 9 scenario's in een echte browser met database en testmailbox.

## 0.4.1 · 2026-12-12

- Databasemigraties lopen nu bij het starten van de server zelf (`src/instrumentation.ts`), want Hostinger start de app met `next start` en niet met `npm start`. Daardoor werden de tabellen eerst niet aangemaakt (`/api/health` gaf `"migrations":0`).
- `/api/health` toont nu ook het versienummer.

## 0.4.0 · 2026-12-12

- Database voor Fase 1: **MySQL bij Hostinger** met **Drizzle ORM** (zie D-006 en D-007).
  - Schema met 16 tabellen voor accounts, zaken, medewerkers, locaties, tafels, QR-codes, tafelsessies, deelnemers en verzoeken, tafelovername, spellen, handen met revisies, uitslagen en auditlog (`src/server/db/schema.ts`, uitleg in `docs/DATABASE_SCHEMA.md`).
  - Eerste migratie `drizzle/0000_init.sql`; wordt automatisch uitgevoerd bij `npm start`. Zonder `DATABASE_URL` wordt dat overgeslagen.
  - Controlepunt `/api/health`: laat zien of de site en de database werken.
- Stappen voor de database in hPanel: `docs/DEPLOYMENT.md`, onderdeel 1b. Voorbeeld van de instellingen: `.env.example`.
- Getest op MariaDB 10.11: tabellen aangemaakt, tweede start doet niets dubbel, en bij een verkeerd wachtwoord blijft de site online.

## 0.3.0 · 2026-12-12

- **Scorebord 101 (demo)** op `/nl/score`, `/tr/score` en `/en/score`, met een knop op de startpagina.
  - Per hand invoeren: wie ging uit, bitsoort, per speler geopend/paren/niet geopend, stenen in de hand, okey in de hand en extra straffen. De punten worden direct berekend.
  - Handen achteraf wijzigen of verwijderen; uitleg per hand.
  - Wedstrijd van 11 handen, daarna "Volgende wedstrijd"; de serie wordt bijgehouden.
  - **Regels aanpassen in de app**: alle waarden en de 5 keuzes uit de open vragen. Alle handen worden direct opnieuw berekend; "Standaardregels herstellen" zet alles terug.
  - Team- en spelersnamen aanpasbaar.
- Demo: alles wordt alleen in de browser van dit toestel bewaard (localStorage). In Fase 1 komt de database.

## 0.2.0 · 2026-12-12

- Game Engine (`src/server/game-engine/`): eerste regelset "101 Okey – teams (101 Arena)", gebaseerd op de toernooiregels in het prototype.
  Berekent de punten per hand (niet geopend, okey in de hand, met paren geopend, bitsoort ×1 tot ×8, bonus voor de uitgaande speler, teamgenoot gewist, extra straffen van 101), het totaal per wedstrijd (11 handen) en de serie (2 van 3).
- Alle regels zijn instellingen, geen vaste code. Vijf onduidelijke punten staan als open vraag in `docs/SPELREGELS_101.md`.
- Tests met Vitest (`npm test`): 131 tests, waaronder een controle dat de uitkomst gelijk is aan de strafcalculator van het prototype.

## 0.1.1 · 2026-12-12

- Build op Hostinger hersteld: Turbopack draait Tailwind/PostCSS nu in worker threads (`next.config.ts`), omdat Hostinger lokale verbindingen tijdens de build blokkeert.

## 0.1.0 · 2026-12-12

- Next.js 16-project (TypeScript, Tailwind CSS) opgezet in de hoofdmap van de repository.
- Meertalige startpagina: Nederlands, Turks, Engels (`/nl`, `/tr`, `/en`), met automatische taalkeuze op basis van de browser.
- Installeerbaar als app (PWA): manifest, voorlopige iconen, service worker.
- 101 Arena-prototype bewaard: `index.html` ongewijzigd, en een kopie bereikbaar via `/prototype/101-arena.html`.
- Documentatie: README, `docs/DEPLOYMENT.md` (Hostinger en Android), `docs/DECISIONS.md`, `docs/TODO.md`.
- Overdracht naar Claude Code: `CLAUDE.md`, `docs/MASTER_PROJECT_SPEC.md` (Master Prompt V1.0), `docs/ANALYSE_FASE0.md` (projectanalyse).
