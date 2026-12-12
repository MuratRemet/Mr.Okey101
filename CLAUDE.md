# OQTime – instructies voor Claude Code

@AGENTS.md

Lees dit bestand eerst helemaal. Het is de overdracht van het project vanuit een eerdere Claude-chat (12 december 2026).

## Project in één alinea

OQTime ("Okey. Anytime. Anywhere.") is een platform voor **fysiek** Okey en 101 Okey spelen aan echte tafels in horecazaken.
Spelers verbinden met een tafel via een QR-code en houden de scores digitaal bij. Later volgen bestellen, afrekenen, reserveringen,
toernooien en loyaliteit. De technologie ondersteunt het fysieke spel en vervangt het niet. Doelmarkten: NL, BE, DE, TR.
Talen: Nederlands, Turks, Engels en Duits (sinds 0.32.0).

## Belangrijkste documenten

| Bestand | Inhoud |
| --- | --- |
| `docs/MASTER_PROJECT_SPEC.md` | **Master Prompt V1.0**: de volledige specificatie en werkafspraken van de eigenaar. Leidend. |
| `docs/ANALYSE_FASE0.md` | Projectanalyse Fase 0: requirements, open beslissingen, architectuur, ERD, rollen, schermen, QR- en overnameproces, risico's, roadmap, MVP-backlog (A1 t/m F3), mappenstructuur. |
| `docs/SPELREGELS_101.md` | Regelset 101 in teams (NL) met open vragen. |
| `docs/DATABASE_SCHEMA.md` | Uitleg van alle tabellen. |
| `docs/DECISIONS.md` | Genomen beslissingen (D-001 t/m D-031). |
| `docs/SECURITY.md` | Beveiligingsmaatregelen en bekende beperkingen. |
| `docs/TODO.md` | Openstaande taken. |
| `docs/DEPLOYMENT.md` | Hostinger (oqtime.muratremet.com) en de Android-app (PWA, later TWA). |
| `CHANGELOG.md` | Wijzigingen per versie. |
| `PROJECT_STATUS.md` | Centraal statusbestand (MP2): wat er is, testen, beperkingen, volgende stappen. |
| `docs/MASTER_PROMPT_2_OKEY_SCORE.md` + `docs/INTEGRATIEPLAN_MP2.md` | Tweede master prompt van Murat (extra input, geen nieuw project) en de vergelijking/volgorde. |
| Branch `archief-101-arena-prototype` | Het oude **101 Arena-prototype** (Turks: scoretabel, strafcalculator, regels, steencamera met Tesseract.js). In 0.8.0 verwijderd uit `main` met toestemming van Murat; bewaard als archief, bijv. voor het camera-idee (AI Vision, Fase 5). |

De schema's uit de analyse staan alleen in het origineel: https://claude.ai/artifact/78v5Q9ke9DntytMtQo29PY

## Over de eigenaar

- Murat wil dat regels en instellingen **altijd achteraf aanpasbaar** blijven; hij zoekt zelf nog andere/lokale regels uit. Leg nooit één variant hard vast in code.

- Murat heeft **beperkte programmeerkennis**. Leg alles begrijpelijk uit, in het **Nederlands**.
- Geef altijd: exacte bestandsnamen en paden, de commando's die hij zelf moet uitvoeren, en wat hij daarna moet zien.
- Vraag toestemming voor ingrijpende architectuurwijzigingen en onomkeerbare handelingen (zoals mergen naar `main`, data verwijderen of hosting wijzigen).
- Behoud werkende functionaliteit en begin niet opnieuw zonder toestemming.

## Werkafspraken (Master Prompt, sectie 35 en 36)

1. Analyseer eerst wat er al is. 2. Ontwikkel modulair, zonder onnodige complexiteit of microservices.
3. Test voordat iets "af" is (build, lint, en later Vitest en Playwright). 4. Houd `CHANGELOG.md`, `docs/TODO.md` en `docs/DECISIONS.md` bij.
5. Maak onderscheid tussen demo, prototype en productie. 6. Beveiliging en privacy (AVG) vanaf het begin; autorisatie altijd server-side.
7. Houd fysieke tafel, tafelsessie, spelsessie, bezoek, bestelling en rekening strikt gescheiden in het datamodel.

## Huidige status (12-12-2026)

- **Versie 0.35.0** (op `main`): foto's/logo bij het zaakprofiel (D-031): tabel `venue_photos` (MEDIUMBLOB), `src/server/venues/photos.ts`, `image.ts`, `/api/business/[id]/photos`, `/api/img/[id]`.
- **Versie 0.34.0**: meldingen personeel (`StaffAlerts`, `/api/business/[id]/pulse`).
- **Versie 0.33.0**: realtime via SSE (D-030): `src/server/realtime/bus.ts` (`publishTable`/`publishBusiness`/`publish`), `/api/live`, `src/lib/use-live.ts`, `AutoRefresh channel`. Nieuwe acties die iets wijzigen: daarna een seintje publiceren.
- **Versie 0.32.0**: Duits (`src/i18n/de.json`, `de` in `src/i18n/config.ts`, Duitse mails). Nieuwe tekst altijd in alle vier de JSON-bestanden zetten.
- **Versie 0.31.0**: bedrijfscijfers (D-029): `src/server/analytics/` (aggregate.ts, service.ts), sectie in `/[lang]/business/[id]/stats`, CSV `/api/business/[id]/analytics`; recht `analytics.view`.
- **Versie 0.30.0**: openbare gids 'Zaak zoeken' (D-028): `src/server/venues/` (profile.ts, service.ts), pagina's `/[lang]/venues`, `/[lang]/v/[id]`, `/[lang]/business/[id]/profile`; profiel in `businesses.settings.profile`.
- **Versie 0.29.0**: sparen/loyaliteit (D-027): `src/server/loyalty/` (rules.ts, service.ts met `awardForGame`/`awardForBill`/`awardForTournament`), tabellen `loyalty_rewards`/`loyalty_ledger`, pagina's `/[lang]/business/[id]/loyalty` en `/[lang]/account/loyalty`; recht `loyalty.redeem`.
- **Versie 0.28.0**: toernooien (Fase 4, D-026): `src/server/tournaments/` (engine.ts + tests, service.ts), tabellen `tournaments`/`tournament_entries`/`tournament_matches`, pagina's `/[lang]/business/[id]/tournaments(/[tid])` en openbaar `/[lang]/tournament/[id]`; recht `tournaments.manage`.
- **Versie 0.27.0**: reserveringen (Fase 3, D-025): `src/server/reservations/` (slots.ts met tijdzones, service.ts), tabel `reservations`, pagina's `/[lang]/r/[id]` (boeken), `/[lang]/account/reservations`, `/[lang]/business/[id]/reservations`; API `/api/r/[id]/availability`; recht `reservations.manage`.
- **Versie 0.26.0**: export als PNG en .xlsx bij het vrije scorebord (`src/lib/score-export.ts`, pakket `fflate`).
- **Versie 0.25.0**: AVG – gegevens downloaden (`/api/account/export`) en account verwijderen (`/[lang]/account/delete`, anonimiseren; D-024): `src/server/auth/account-data.ts`.
- **Versie 0.24.0**: gebruikers zoeken/blokkeren in Beheer (D-023): `searchUsers`/`setUserBlocked` in `src/server/admin/service.ts`, `userBlockAction`, `components/admin/BlockUser.tsx`; `users.blocked_at`.
- **Versie 0.23.0**: tweestapsverificatie (D-022): `src/server/auth/totp.ts`, `twofa.ts`, pagina `/[lang]/account/2fa`; verplicht voor beheerders (`PublicUser.adminNeeds2fa`); env `TOTP_KEY` (aanbevolen), noodknop `ADMIN_2FA=off`.
- **Versie 0.22.0**: spelers, geschiedenis, statistieken en back-up bij het vrije scorebord (`src/lib/free-stats.ts`, `components/scoreboard/FreeExtras.tsx`; alles in localStorage).
- **Versie 0.21.0**: navigatiebalk `components/BottomNav.tsx` (in `app/[lang]/layout.tsx`, binnen Suspense) en spelregelpagina `/[lang]/rules`.
- **Versie 0.20.0**: vrij scorebord met rekenmachine/sneltoetsen/export (MP2, D-021): `components/scoreboard/FreeScoreboard.tsx`, `ScoreModes.tsx`, `src/lib/calc-expr.ts`.
- **Versie 0.19.0**: Fase 2 – menukaart, bestellen aan tafel, bestelscherm en afrekenen (D-020): `src/server/orders/service.ts`, `app/[lang]/business/order-actions.ts`, `app/[lang]/t/[code]/order-actions.ts`, `/api/t/[code]/orders`, `components/orders/OrderPanel.tsx`, pagina's `/business/[id]/menu` en `/business/[id]/orders`.
- **Versie 0.18.0**: spelers delen camerabeelden om te leren, wachtrij 'Te controleren' in de leer-tool (D-019), `/api/vision/contribute`, `components/calc/share.ts`.
- **Versie 0.17.0**: live camera in de rekenhulp (D-018): `components/calc/LiveCamera.tsx`, `useVisionModel.ts`.
- **Versie 0.16.x**: leer-tool `/[lang]/admin/vision` + gratis herkenning op het toestel `src/lib/vision-local/` (D-017), tabel `vision_samples`, `/api/vision/samples`, `/api/vision/model`.
- **Versie 0.15.x**: camera-herkenning in de rekenhulp (D-016): `src/server/vision/`, `/api/vision/tiles`, `components/calc/CameraScan.tsx`; env `ANTHROPIC_API_KEY`; zaakinstellingen `calculatorEnabled`/`cameraEnabled`.
- **Versie 0.14.0**: spelgeschiedenis en statistieken (E6, D-015): `src/server/history/` (aggregate + service), pagina's `/[lang]/account/games`, `/[lang]/games/[id]`, `/[lang]/business/[id]/stats`.
- **Versie 0.13.0**: team/medewerkers uitnodigen (C4, D-014): `src/server/business/team.ts`, `app/[lang]/business/team-actions.ts`, pagina's `/[lang]/business/[id]/team` en `/[lang]/invite/[token]`, tabel `business_invites`; `?next=` na inloggen.
- **Versie 0.12.0**: spelregels 101 bevestigd (D-013): paren-uitgang ×2 voor iedereen, extra hand bij gelijkspel (`allowTieExtraHand`), hand niet meetellen (`allowVoidHand`, `HandInput.voided`).
- **Versie 0.11.x**: alleen-host score-invoer (`game.scoreEntry`, `claimHost`) en rekenhulp (`game-engine/tiles.ts`, `src/components/calc/Calculator.tsx`, `/[lang]/calculator`); D-012. Camera = Fase 5.
- **Versie 0.10.0**: 101 met 3 of 4 spelers, solo of teams (D-011; `game-engine/players.ts`; `game.mode`/`game.teamIds` in de tafelstate). Versie 0.9.0: Super Admin-basis (`/[lang]/admin`, `src/server/admin/service.ts`, `src/server/auth/admin.ts`; beheerders via env `PLATFORM_ADMIN_EMAILS`, alleen met bevestigd e-mailadres). Versie 0.8.0: instellingen per zaak (`/[lang]/business/[id]/settings`, `getBusinessSettings`/`updateBusinessSettings`, `rulesForBusiness`, `sanitizeRuleSet101`; D-010). 101 Arena-prototype verwijderd. Versie 0.7.0: spelen aan tafel in `src/server/table/` (service, identity met gast-cookie `oqtime_guest`, types), state-API `/api/t/[code]` (polling 4 s), acties `src/app/[lang]/t/[code]/actions.ts`, app `src/components/table/TableApp.tsx`; dashboard toont live status en 'Tafel vrijgeven'. Gasten zonder account mogen spelen (D-009). Tijden in de database zijn UTC: gebruik `UTC_TIMESTAMP()` in handmatige SQL. Versie 0.6.0: zaken/vestigingen/tafels/QR in `src/server/business/` (service + permissions + labels), schermen `src/app/[lang]/business/` en tafelpagina `src/app/[lang]/t/[code]/`. Pagina's met een onbekende id (zoals `[id]`, `[code]`) staan helemaal binnen `<Suspense>`, anders faalt de build. Versie 0.5.0: Accounts (B1): `src/server/auth/` (scrypt, sessiecookie `oqtime_session`, tokens, rate limit), mail in `src/server/mail/` (SMTP, Gmail oqtime.app@gmail.com; testknop op `/[lang]/admin`), schermen in `src/app/[lang]/account/`. Let op bij Cache Components: lees eerst `cookies()` vóór andere checks, anders wordt een pagina vooraf vastgelegd. Versie 0.4.1: Database: MySQL bij Hostinger via Drizzle (`src/server/db/`, migraties in `drizzle/`, automatisch bij serverstart via `src/instrumentation.ts` (Hostinger start met `next start`), controle via `/api/health`; zie `docs/DATABASE_SCHEMA.md`, D-006/D-007). **Niet Prisma**: de schema-engine-download werkt hier niet. Versie 0.3.0: Scorebord-demo op `/[lang]/score` (`src/components/scoreboard/`, opslag in localStorage, regels aanpasbaar in de app). Versie 0.2.0: Game Engine met regelset 101 teams in `src/server/game-engine/` (tests: `npm test`; regels en open vragen: `docs/SPELREGELS_101.md`). Basis uit 0.1.0: Next.js 16 + React 19 + TypeScript + Tailwind 4 in de hoofdmap.
  Meertalige startpagina (`src/app/[lang]/`, vertalingen in `src/i18n/*.json`), `src/proxy.ts` voor taalkeuze, PWA-manifest (`src/app/manifest.ts`),
  service worker `public/sw.js`, voorlopige iconen.
  `npm run build` en `npm run lint` slagen.
- **Branch `main`**: hoofdversie sinds 12-12-2026 (samengevoegd met `oqtime-start` na akkoord van Murat). Werk voortaan op `main`. Het 101 Arena-prototype is in 0.8.0 verwijderd (archief-branch).
- **Hostinger**: live op https://oqtime.muratremet.com sinds 12-12-2026 (Node.js-app, Next.js, Node 22.x, automatisch deployen; Murat zet de branch om van `oqtime-start` naar `main`).
  Hostinger blokkeert lokale netwerkverbindingen tijdens de build; daarom staat in `next.config.ts`
  `experimental.turbopackPluginRuntimeStrategy: "workerThreads"`. Niet verwijderen.
- Let op: dit is Next.js 16. Middleware heet hier `proxy.ts`. Lees de docs in `node_modules/next/dist/docs/` voordat je Next-code schrijft.

## Open beslissingen van Murat (blokkeren Fase 1)

1. ~~101-regels~~: bevestigd (D-013). Klassiek Okey: regels volgen nog.
2. Wie scores invoert. Voorstel: iedereen voert in, een andere speler bevestigt.
3. ~~Gasten~~: besloten (D-009): ja, spelen en scores; extra's alleen met account. Score-bevestiging: optioneel.
4. Welke pilotzaak, met hoeveel tafels.
5. ~~Hosting database~~: besloten, MySQL bij Hostinger (D-006). Realtime: SSE sinds 0.33.0 (D-030), polling als vangnet.

## Volgende stappen

1. Controleren dat Hostinger vanaf `main` deployt (`/api/health` toont de versie).
2. Regels klassiek Okey van Murat ontvangen en als tweede regelset bouwen.
3. Wireframes van de 6 kernschermen (scan, sessie instellen, wachtkamer, scorebord, tafel bezet, dashboard-tafeloverzicht).
4. MVP-backlog (A1 t/m F3) is af, inclusief 2FA (0.23.0). Daarna Fase 2 (menu, bestellen, rekeningen). Zie `docs/ANALYSE_FASE0.md`, onderdeel 13.
