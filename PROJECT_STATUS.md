# OQTime – projectstatus

> Centraal statusbestand (MP2 §23). Wie verder werkt (een andere chat of Claude Code): lees dit bestand, `CLAUDE.md` en `CHANGELOG.md`.

**Actuele versie:** 0.25.0 · **Datum:** 12-12-2026 · **Live:** https://oqtime.muratremet.com (`/api/health` toont versie en database)
**Broncode:** GitHub `MuratRemet/Mr.Okey101`, branch `main` (Hostinger deployt automatisch).
**Techniek:** Next.js 16 + React 19 + TypeScript + Tailwind 4, MySQL (Hostinger) via Drizzle, PWA (installeerbaar op Android, iPhone en Windows).

## Wat er is (getest en werkend)

| Onderdeel | Waar | Versie |
|---|---|---|
| Meertalige site NL/TR/EN, PWA | `src/app/[lang]/`, `src/i18n/` | 0.1 |
| Accounts, e-mailbevestiging, wachtwoord vergeten (Gmail oqtime.app@gmail.com) | `src/server/auth/`, `src/server/mail/` | 0.5, 0.11.2 |
| Zaken, vestigingen, tafels, QR-codes, instellingen per zaak | `src/server/business/` | 0.6–0.8 |
| Spelen aan tafel via QR (gasten mogen), 3/4 spelers, solo/teams, live meekijken, host-overname | `src/server/table/`, `components/table/TableApp.tsx` | 0.7–0.11 |
| 101-regels (bevestigd door Murat), aanpasbaar per zaak | `src/server/game-engine/`, `docs/SPELREGELS_101.md` | 0.2, 0.12 |
| Scorebord 101 (op het toestel) | `/[lang]/score` → tab '101' | 0.3 |
| **Vrij scorebord** (2/3/4 spelers of paren, rekenmachine + Okey-sneltoetsen, ongedaan maken, CSV/delen/PDF, offline) | `/[lang]/score` → tab 'Vrije puntentelling' | 0.20 |
| Rekenhulp stenen + live camera + gratis herkenning die Murat zelf leert | `/[lang]/calculator`, `src/lib/vision-local/`, `/[lang]/admin/vision` | 0.11–0.18 |
| Team uitnodigen (rollen) | `/[lang]/business/[id]/team` | 0.13 |
| Spelgeschiedenis en statistieken (speler + zaak) | `/[lang]/account/games`, `/[lang]/business/[id]/stats` | 0.14 |
| Platformbeheer (zaken, mail testen, camera leren) | `/[lang]/admin` | 0.9+ |
| **Fase 2: menukaart, bestellen aan tafel, bestelscherm, afrekenen** | `/[lang]/business/[id]/menu`, `/orders`, tafelpagina | 0.19 |

## Bevestigde spelregels
Zie `docs/SPELREGELS_101.md` (D-013). Klassiek Okey: wacht op regels van Murat.

## Testen
- Automatisch: `npm test` (Vitest, 190+ tests: spelregels, rekenhulp, rekenmachine, statistieken, herkenning).
- Per update eind-tot-eind getest met Playwright (browser) op een testdatabase; resultaten staan in het gesprek en in `CHANGELOG.md`.
- Herkenning gemeten op Murats leerfoto's: getal 81–83%, kleur 97% (`src/lib/vision-local/eval.test.ts`).

## Bekende beperkingen
- De live site kan vanuit de ontwikkelomgeving niet worden geopend; Murat controleert na elke update `/api/health`.
- Vrij scorebord bewaart op het toestel (niet in de cloud, niet gedeeld tussen telefoons). Gedeeld spelen loopt via de tafel-QR.
- Online betalen nog niet (afrekenen bij kassa/bediening, D-020).
- 2FA voor beheerders: klaar (0.23.0), verplicht. Zet bij Hostinger ook `TOTP_KEY`.

## Openstaand / volgende stappen
Zie `docs/INTEGRATIEPLAN_MP2.md` (volgorde) en `docs/TODO.md`:
1. ~~Vaste navigatiebalk~~ en spelregelpagina: klaar (0.21.0).
2. ~~Spelersbeheer~~, geschiedenis, statistieken (per periode, onderling) en back-up bij het vrije scorebord: klaar (0.22.0). Nog niet: per team-statistieken over meerdere spellen, PNG/Excel-export, synchroniseren met het account.
3. Klassiek Okey (regels van Murat nodig).
4. Play Store (TWA), online betalen.

## Belangrijke documenten
`CLAUDE.md` · `CHANGELOG.md` · `docs/MASTER_PROJECT_SPEC.md` (MP1) · `docs/INTEGRATIEPLAN_MP2.md` (MP2) · `docs/DECISIONS.md` · `docs/DATABASE_SCHEMA.md` · `docs/SECURITY.md` · `docs/DEPLOYMENT.md` · `docs/TODO.md`
