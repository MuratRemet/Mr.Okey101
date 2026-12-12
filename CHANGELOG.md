# Changelog

## 0.35.0 – 12-12-2026

Foto's en logo bij het zaakprofiel (D-031).

- Dashboard → 🏪 Profiel → **📷 Foto's en logo**: logo kiezen en tot 8 sfeerfoto's toevoegen (meerdere tegelijk), volgorde wijzigen (← →), verwijderen.
- Foto's worden **in de browser verkleind** (foto's max. 1600 px JPEG, logo max. 512 px) voordat ze worden verstuurd: snel uploaden, weinig opslag (± 25 kB per foto in de test).
- Profielpagina: fotostrook bovenaan (veegbaar) en logo naast de naam. Gids 'Zaak zoeken': eerste foto als kaartfoto en logo naast de naam.
- Veiligheid: de server controleert de eerste bytes (alleen echte JPEG/PNG/WebP, 64–4000 px, max. 900 kB), weigert alles anders (bijv. een SVG met script); afbeeldingen worden geserveerd met `nosniff` en een strikte CSP; beheren alleen met `business.edit`.
- Opslag in de database (tabel `venue_photos`, migratie `0013_venue_photos`), zodat foto's een nieuwe deploy bij Hostinger overleven.
- Nieuw: `src/server/venues/image.ts` (+ tests), `src/server/venues/photos.ts`, `/api/business/[id]/photos`, `/api/img/[id]`, `components/venues/PhotoManager.tsx`.
- Getest: Vitest (JPEG/PNG/WebP herkennen met afmetingen, nepbestanden weigeren); Playwright (logo + 2 foto's uploaden en verkleinen, nepfoto geweigerd, volgorde, profielpagina en gids tonen de foto's, cacheheaders, zonder login 401).

## 0.34.0 – 12-12-2026

Meldingen voor het personeel.

- Op het dashboard, het bestelscherm en het reserveringsscherm: knop **🔕 Meldingen uit / 🔔 Meldingen aan** (per toestel onthouden).
- Aan: bij een **nieuwe bestelling**, **reserveringsaanvraag** of **tafelovername** klinkt een 'ding-dong', verschijnt een melding van het systeem (als het tabblad op de achtergrond staat en toestemming is gegeven) en staat het aantal open meldingen vooraan in de tabtitel, bijv. '(2) OQTime'. Tellers als oranje labels naast de knop.
- Werkt live (via 0.33.0); geen geluidsbestand nodig (Web Audio).
- Nieuw: `src/server/business/pulse.ts`, `/api/business/[id]/pulse` (alleen medewerkers), `components/business/StaffAlerts.tsx`.
- Getest: Playwright (aanzetten, speler bestelt aan tafel → binnen een seconde geluid, label '1 nieuwe bestelling' en '(1)' in de titel; blijft aan na herladen).

## 0.33.0 – 12-12-2026

Realtime updates (D-030).

- Tafel, bestellingen, dashboard, reserveringen en toernooien werken nu **direct** bij (gemeten 0,1–0,3 s) in plaats van elke 4–15 seconden.
- Hoe: Server-Sent Events op `/api/live?ch=…`. De server stuurt alleen 'er is iets veranderd'; de browser haalt daarna zelf de nieuwe stand op met de gewone rechtencontrole. Kanalen: `t:<qr-code>` (tafel), `b:<zaak>` (alleen medewerkers), `tour:<toernooi>`.
- Vangnet: valt de live-verbinding weg (of buffert een proxy), dan ververst de app gewoon zelf zoals voorheen; met live-verbinding nog af en toe (30–60 s).
- Seintjes na: alle acties aan tafel, bestellen, bestelstatus/afrekenen, tafel blokkeren/vrijgeven, reserveringen, toernooien, sparen en profiel.
- Nieuw: `src/server/realtime/bus.ts`, `src/app/api/live/route.ts`, `src/lib/use-live.ts`; `AutoRefresh` heeft nu een `channel`.
- Getest: Playwright met meerdere browsers (dashboard ziet nieuwe sessie na 0,2 s, host ziet verzoek na 0,1 s, gast toegelaten na 0,3 s); kanaal `b:` zonder login → 403; bestaande tafel-/geschiedenistest groen.

## 0.32.0 – 12-12-2026

Duits als vierde taal (DE/AT/CH en Duitstalig België).

- Volledige Duitse vertaling van de app: `src/i18n/de.json` (alle schermen: tafel, scorebord, rekenhulp, bestellen, reserveren, toernooien, sparen, gids, beheer, 2FA, privacy).
- Duitse e-mails: bevestigen, wachtwoord herstellen, uitnodiging en alle reserveringsmails.
- Taalkeuze: `/de/...`; browsers met Duits als voorkeurstaal komen automatisch op `/de`. Taalknop DE op de startpagina.
- Controle: alle sleutels aanwezig en alle invulvelden (`{name}` enz.) gelijk aan de andere talen (script). Getest: 8 belangrijke pagina's in het Duits, automatische taalkeuze.
- Let op: de vertaling is door Claude gemaakt; laat een moedertaalspreker de belangrijkste schermen nog nalezen.

## 0.31.0 – 12-12-2026

Bedrijfscijfers voor de zaak (Analytics, D-029).

- Dashboard → **📊 Statistieken** heeft nu bovenaan **💶 Omzet en zaak** (alleen eigenaar en manager): omzet (afgerekend), aantal rekeningen en gemiddelde, bestellingen (en geannuleerd), reserveringen en gasten.
- Grafieken: omzet en spellen per dag/week/maand (afhankelijk van de periode 7/30/90/365 dagen), omzet per uur van de dag en per weekdag (in de tijdzone van de zaak).
- **Populairste producten** (top 10 op aantal, met omzet), **reserveringen** per status met no-show-percentage en aandeel online geboekt, **sparen** (actieve spaarders, gegeven en ingewisselde punten).
- **Exporteren (CSV/Excel)** per periode: `/api/business/<zaak>/analytics?days=30`.
- Recht `analytics.view` (eigenaar en manager); bediening/kassa/keuken zien de omzet niet.
- Nieuw: `src/server/analytics/` (aggregate.ts + tests, service.ts), `components/history/AnalyticsSection.tsx`. Geen databasewijziging.
- Getest: Vitest (periodes, lokale uren, producten samenvoegen, geannuleerd niet meetellen, no-show, sparen, CSV); Playwright: tegels, top-producten, reserveringen, CSV-download, 365 dagen per maand, vreemde krijgt 403.

## 0.30.0 – 12-12-2026

Zaken vinden: openbare gids en profielpagina per zaak (D-028).

- **🔎 Zaak zoeken** (`/venues`, knop op de startpagina): zoeken op naam, plaats of postcode; per zaak 'Nu open', live vrije tafels ('3 van 12 tafels vrij'), en of je kunt reserveren. Open zaken met de meeste vrije tafels bovenaan.
- **Profielpagina** (`/v/<zaak>`): beschrijving, live vrije/bezette tafels, knoppen Tafel reserveren / Route (Google Maps) / Bellen, adres, telefoon, website, Instagram, openingstijden (vandaag vet), open toernooien, spaarprogramma met beloningen en de menukaart met prijzen.
- **Zaak beheert het profiel** (Dashboard → **🏪 Profiel**): zichtbaar in de gids aan/uit (standaard uit), beschrijving, adres, telefoon, website, Instagram, openingstijden per dag (ook na middernacht), menukaart wel/niet openbaar.
- Privacy: de gids toont alleen aantallen tafels, nooit namen van spelers of gasten. Links worden gecontroleerd (alleen http/https, Instagram-naam alleen letters/cijfers/./_).
- Nieuw: `src/server/venues/` (profile.ts + tests, service.ts), pagina's `/[lang]/venues`, `/[lang]/v/[id]`, `/[lang]/business/[id]/profile`. Geen databasewijziging (profiel in `businesses.settings.profile`).
- Getest: Vitest (links, opschonen, 'nu open' ook na middernacht); Playwright: niet zichtbaar → niet te vinden, profiel invullen, gevaarlijke link gefilterd, zoeken op plaats/postcode/naam, profielpagina, startpaginaknop, geen toegang voor anderen.

## 0.29.0 – 12-12-2026

Loyaliteit / sparen (Fase 4, D-027).

- **Zaak** (Dashboard → **⭐ Sparen**): sparen aan/uit en zelf instellen hoeveel punten per spel, extra bij winst, per euro (bij afrekenen) en per toernooi; een spel telt pas vanaf X handen en max. X spellen per dag (tegen 'punten farmen'). Beloningen toevoegen (bijv. 'Gratis thee' = 100 punten) en verbergen. Alles achteraf aan te passen.
- **Aan de bar**: klant opzoeken met de **klantcode** (8 tekens + QR in de app) of het e-mailadres; saldo en laatste punten zien; **beloning inwisselen** (nooit onder nul) en **punten corrigeren** met reden. Cijfers: aantal spaarders, uitgegeven en ingewisselde punten.
- **Speler** (Mijn account → **⭐ Mijn spaarkaarten**): klantcode met QR, punten per zaak, voortgang naar elke beloning, laatste punten.
- **Automatisch verdienen**: na 'Spel beëindigen' (iedere speler met account, plus winnaars), na afrekenen (per hele euro van de eigen bestellingen) en bij de start van een toernooi (online ingeschreven deelnemers). Nooit dubbel (unieke index per bron).
- Rechten: `loyalty.redeem` voor eigenaar, manager, bediening en kassa; instellingen en beloningen alleen met `business.edit`.
- AVG: spaarpunten en reserveringen zitten nu in 'Mijn gegevens downloaden'; bij account verwijderen worden ook naam/telefoon bij reserveringen en toernooi-inschrijvingen gewist.
- Nieuw: `src/server/loyalty/` (rules + tests, service), tabellen `loyalty_rewards` en `loyalty_ledger` (migratie `0012_loyalty`), `components/loyalty/RedeemButton.tsx`.
- Getest: Vitest; Playwright: sparen aanzetten, beloning, spel spelen → 10+5 punten, afrekenen € 12,50 → 12 punten, klant ziet kaart, zoeken op code en e-mail, inwisselen geblokkeerd bij te weinig punten, correctie, inwisselen, niet onder nul, klant heeft geen toegang tot het beheer, export.

## 0.28.0 – 12-12-2026

Toernooien (Fase 4, D-026).

- Dashboard → **🏆 Toernooien**: toernooi aanmaken met naam, datum/tijd, **knock-out** of **competitie** (iedereen tegen iedereen), **paren** (101 in teams) of **individueel**, max. deelnemers, punten winst/gelijk/verlies, 'laagste score wint' en informatie voor spelers (inleg/prijzen als tekst; OQTime regelt geen geld).
- Fases: concept → inschrijving open (deelbare link) → bezig → afgelopen; annuleren kan altijd.
- **Inschrijven**: spelers zelf via de link (account met bevestigd e-mailadres; bij paren met naam partner en teamnaam), of de zaak voegt deelnemers toe.
- **Starten**: schema automatisch, met loting of op volgorde van inschrijving. Knock-out vult aan met vrije rondes (byes) voor de beste plaatsen; competitie via de cirkelmethode (niemand twee keer per ronde).
- **Uitslagen**: per wedstrijd scores en tafel; winnaar volgt uit de scores of kies je zelf. Knock-out-winnaars schuiven door naar de volgende ronde; corrigeren kan zolang de volgende ronde nog niet gespeeld is. Toernooi sluit automatisch na de finale of de laatste competitiewedstrijd.
- **Stand** (competitie): punten, saldo (bij 101: laagste wint), onderling resultaat.
- **Openbare pagina** `/tournament/<id>`: info, inschrijven/uitschrijven, deelnemers, schema (Kwartfinale, Halve finale, Finale), stand en winnaar; ververst elke 20 s. Open toernooien staan ook op de boekingspagina van de zaak.
- Recht `tournaments.manage` (eigenaar, manager en de rol 'toernooi').
- Nieuw: `src/server/tournaments/` (engine + tests, service), tabellen `tournaments`, `tournament_entries`, `tournament_matches` (migratie `0011_tournaments`), `components/tournaments/`.
- Ook: boekingspagina en toernooipagina gaven een 'Date.now() while prerendering'-melding in de serverlog; opgelost met `connection()`.
- Getest: Vitest (knock-out met byes, doorschuiven, loting, competitieschema, stand); Playwright: aanmaken, concept niet openbaar, inschrijving openen, speler schrijft zich in, deelnemers toevoegen, starten, gelijk zonder winnaar geweigerd, knock-out tot winnaar, openbare pagina, competitie met gelijkspel en eindstand.

## 0.27.0 – 12-12-2026

Reserveringen (Fase 3, D-025).

- **Voor gasten**: boekingspagina `/r/<zaak>` (link om te delen op website, Instagram, Google): aantal personen, dag, vrije tijden, telefoon en opmerking. Account met bevestigd e-mailadres nodig. Direct bevestigd (of 'aangevraagd' als de zaak zelf wil goedkeuren). **Mijn account → 📅 Mijn reserveringen**: overzicht en zelf annuleren.
- **Voor de zaak**: Dashboard → **📅 Reserveringen**: dagoverzicht (vorige/volgende dag), per reservering bevestigen/afwijzen, aan tafel, niet gekomen, annuleren, andere tafel kiezen; **telefonische reservering invoeren** (tafel automatisch of zelf kiezen); boekingslink kopiëren.
- **Instellingen** (eigenaar): online reserveren aan/uit, automatisch bevestigen, duur (standaard 2 uur), tijden per 15/30/60 min, minimaal van tevoren, max. dagen vooruit, max. personen, tafel vasthouden vanaf X min, openingstijden per weekdag (ook na middernacht). Alles achteraf aanpasbaar.
- **Slim tafels kiezen**: kleinste vrije tafel waar de groep past; nooit dubbel geboekt (vergrendeling in de database). Max. 3 openstaande reserveringen per gast per zaak.
- **Tafelstatus**: het dashboard toont '📅 Gereserveerd 20:00' bij de tafel; de QR-tafelpagina waarschuwt spelers (alleen de tijd, geen naam).
- **E-mails** (NL/TR/EN): bevestigd, aanvraag ontvangen, afgewezen, geannuleerd door de zaak.
- Tijdzones: tijden in de database in UTC, op het scherm in de tijdzone van de zaak (zomer-/wintertijd getest).
- Nieuw: `src/server/reservations/` (slots + tests, service), tabel `reservations` (migratie `0010_reservations`), recht `reservations.manage` (eigenaar, manager, bediening), mails `src/server/mail/reservation.ts`.
- Getest: Vitest (tijdzones, tijdsloten, tafelkeuze); Playwright: instellingen aan, boeken als gast, volle tijden, mijn reserveringen, dagoverzicht, dubbele boeking geweigerd, automatische tafel, annuleren met mail, dashboard- en tafelpagina-melding.

## 0.26.0 – 12-12-2026

Export als afbeelding en Excel (MP2 §16).

- Vrij scorebord en Geschiedenis: knoppen **🖼 Afbeelding** (PNG, op de telefoon direct delen via WhatsApp e.d.; anders downloaden) en **📊 Excel** (echt .xlsx-bestand). CSV, delen als tekst en printen blijven.
- Afbeelding: titel met datum, alle rondes, totalen, teamtotalen, winnaar (kolommen van de winnaar gemarkeerd), min-scores in rood.
- Excel: getallen als echte getallen (rekenen in Excel kan), koppen en totalen vet.
- Nieuw: `src/lib/score-export.ts` (+ test), `src/components/scoreboard/export.ts`, `sheetOf` in `free-stats.ts`. Nieuw pakket `fflate` (MIT, klein, voor het zip-formaat van .xlsx).
- Getest: Vitest; Playwright (spel in paren → Excel geopend met openpyxl en LibreOffice, PNG bekeken, export vanuit geschiedenis).

## 0.25.0 – 12-12-2026

Privacy (AVG): gegevens downloaden en account verwijderen (D-024).

- **Mijn account → Privacy en gegevens**: knop **📦 Mijn gegevens downloaden** (`/api/account/export`, JSON met profiel, rollen bij zaken, inlogsessies, tafelbezoeken, spellen, bestellingen en activiteitenlog; zonder wachtwoord of 2FA-geheim; max. 5 per uur).
- **Account verwijderen** (`/[lang]/account/delete`): met wachtwoord en vinkje. Naam, e-mail, wachtwoord, 2FA en sessies worden gewist; scores en bestellingen blijven anoniem ('—') voor medespelers en de boekhouding van de zaak. Hetzelfde e-mailadres kan daarna opnieuw registreren.
- Niet mogelijk als je de **enige eigenaar** van een zaak bent (eerst een andere eigenaar toevoegen) of als je **platformbeheerder** bent.
- Beheer → Gebruikers: knop **Verwijderen (AVG)** voor verzoeken per e-mail.
- Logboek: `user.export_data`, `user.delete`, `admin.user.delete`.
- Nieuw: `src/server/auth/account-data.ts`, `components/auth/DeleteAccount.tsx`. Geen databasewijziging.
- Getest (Playwright): export, fout wachtwoord, verwijderen → uitgelogd en oude login werkt niet, opnieuw registreren met hetzelfde adres, enige eigenaar geblokkeerd, beheerder geblokkeerd, verwijderen door beheerder.

## 0.24.0 – 12-12-2026

Gebruikersbeheer in Beheer (D-023).

- Beheer → **Gebruikers**: zoeken op naam of e-mailadres (max. 50 resultaten), met per gebruiker: bevestigd, beheerder, 🔐 2FA, geblokkeerd, lid sinds, laatst ingelogd en aantal zaken.
- **Blokkeren** (met reden voor het logboek) en **deblokkeren**. Een geblokkeerd account wordt direct overal uitgelogd en ziet bij inloggen 'Dit account is geblokkeerd'. Jezelf en andere beheerders kun je niet blokkeren.
- Database: migratie `0009_user_block` (`users.blocked_at`, `users.blocked_reason`).
- Getest: Playwright: zoeken, blokkeren met reden, gebruiker direct uitgelogd, inloggen geweigerd, deblokkeren, beheerder zonder knop, zoeken met `%` veilig; logboek `admin.user.block`/`unblock`.

## 0.23.0 – 12-12-2026

Tweestapsverificatie (2FA) – laatste punt van de MVP-lijst (F3), D-022.

- Nieuwe pagina **Mijn account → 🔐 Tweestapsverificatie** (`/[lang]/account/2fa`): instellen met QR-code, code van 6 cijfers, 10 herstelcodes; nieuwe herstelcodes maken; uitzetten.
- **Verplicht voor beheerders**: `/admin` en `/admin/vision` openen pas na 2FA; zonder 2FA word je naar de instelpagina gestuurd. Optioneel voor iedereen.
- Inloggen met 2FA aan: na het wachtwoord volgt de code (of een herstelcode).
- Beveiliging: codes niet herbruikbaar, max. 6 foute pogingen per 10 min, herstelcodes alleen als hash, geheim versleuteld met `TOTP_KEY`, audit-log.
- Database: migratie `0008_twofa` (kolommen in `users` en `user_sessions`).
- Ook opgelost: sessiecontrole meldde 'new Date() while prerendering' in de serverlog (nu `io()` in `session.ts`).
- Nieuw: `src/server/auth/totp.ts` (+ tests met RFC-vectoren), `src/server/auth/twofa.ts`, `src/components/auth/TwoFactor.tsx`.
- Getest: Vitest 197 geslaagd; Playwright: instellen, foute code, beheer open, tweede apparaat (code vereist), herstelcode één keer bruikbaar, gewone gebruiker krijgt 404, uitzetten.

## 0.22.0 – 12-12-2026

Spelersbeheer en statistieken voor het vrije scorebord (MP2 §13–16).

- Vrij scorebord heeft drie tabbladen: **Spel**, **Spelers**, **Geschiedenis**.
- Spelers worden vanzelf bewaard bij het starten van een spel (naam, kleur, avatar) en zijn bij een nieuw spel met één tik te kiezen.
- Knop **🏁 Spel afronden** bewaart het spel in de geschiedenis op dit toestel (max. 300 spellen); 'Weggooien' bewaart niets.
- Geschiedenis: uitslag, winnaar, rondes en duur; rondetabel openklappen, **verder spelen** of verwijderen.
- Statistieken per speler: gespeeld, gewonnen, winst-%, gemiddelde, beste score; **onderling** (head-to-head) en **spellen per week/maand/jaar**.
- **Back-up downloaden / terugzetten** (JSON-bestand), bijvoorbeeld voor een nieuwe telefoon. Terugzetten voegt samen.
- Nieuw: `src/lib/free-stats.ts` (+ tests), `src/components/scoreboard/FreeExtras.tsx`.
- Getest: Vitest 194 geslaagd; Playwright: 2 spellen afronden, statistieken, onderling, back-up, hervatten, terugzetten op een tweede 'toestel'.

## [0.21.0] – 2026-12-12

### Toegevoegd (MP2 §10/§12)
- **Vaste navigatiebalk onderin** (`components/BottomNav.tsx`): Home, Scorebord, Rekenhulp, Spellen, Account – op alle schermen behalve de tafelapp na de QR-scan. Vaste knoppen onderin schuiven mee omhoog.
- **Spelregelpagina** (`/[lang]/rules`, link op de accountpagina): wordt rechtstreeks uit de centrale regelset gemaakt, dus altijd gelijk aan wat de app rekent.

## [0.20.0] – 2026-12-12

### Toegevoegd (Master Prompt 2 – 'Okey Score', als verbetering van het bestaande systeem)
- **Vrij scorebord** op `/[lang]/score` (tab 'Vrije puntentelling', naast het bestaande 101-scorebord): 2, 3 of 4 spelers of paren (2 teams van 2, teamnamen), rondes als rijen, vaste kolomkoppen, totaalrij altijd zichtbaar, teamtotalen, leider gemarkeerd (👑, laagste of hoogste wint), leeg ≠ 0, ronde verwijderen, ongedaan maken, automatisch opslaan en hervatten op het toestel (ook offline).
- **Rekenmachine bij elke scorecel**: + − × ÷, haakjes, ±, C, ⌫, =, vorige waarde zichtbaar, aanpasbare Okey-sneltoetsen (+10 +20 +50 +100 +101 +202 −101 ×2 ×4). Veilige berekening zonder `eval` (`src/lib/calc-expr.ts`, met tests: 12+13+8+5+10 = 48, ×2 = 96).
- **Exporteren en delen**: CSV (opent in Excel), delen via het deelmenu van de telefoon (WhatsApp, e-mail), afdrukken/PDF.
- `PROJECT_STATUS.md` (centraal statusbestand), `docs/INTEGRATIEPLAN_MP2.md` (vergelijking MP2 ↔ huidig systeem), `docs/MASTER_PROMPT_2_OKEY_SCORE.md`.

## [0.19.0] – 2026-12-12

### Toegevoegd – Fase 2: bestellen aan tafel
- **Menukaart per zaak** (`/[lang]/business/[id]/menu`): categorieën, producten met prijs (in centen opgeslagen), omschrijving, 'op' (tijdelijk) en verwijderen. Bestellen aan/uit per zaak (standaard uit).
- **Bestellen via de tafel-QR** (blok '🍵 Bestellen' op de tafelpagina): alleen met een bevestigd account (D-009); winkelmandje, opmerking, status van je bestellingen en wat nog te betalen is. Prijzen komen altijd uit de database; naam en prijs worden bij het bestellen vastgelegd.
- **Bestelscherm voor de bediening** (`/[lang]/business/[id]/orders`, ververst elke 5 s): nieuwe bestellingen per tafel, 'Klaarmaken', 'Geserveerd', 'Annuleren'; openstaande rekeningen per tafel met 'Afgerekend' (maakt één rekening en koppelt de bestellingen); afgerekend in de laatste 24 uur.
- Nieuwe rechten: `menu.manage` (eigenaar, manager), `orders.handle` (+ bediening, keuken, kassa), `bills.settle` (+ bediening, kassa).
- Tabellen `menu_categories`, `menu_items`, `orders`, `order_items`, `bills` (migratie `0007_orders`). Tafel, tafelsessie, bestelling en rekening blijven gescheiden.

## [0.18.0] – 2026-12-12

### Toegevoegd
- **Leren tijdens het spelen**: in de live camera (na 'Pauze') en na een foto kan een speler het beeld delen ('📤 Deel om de app te leren'). Het beeld en de herkende stenen gaan naar een wachtrij (`/api/vision/contribute`, max 10 per uur per verbinding, max 300 in de wachtrij).
- **Camera leren → Te controleren**: beheer opent een gedeeld beeld met alle herkende stenen al ingevuld, verbetert waar nodig en slaat op; pas dan telt het mee (`vision_samples.status` pending → approved). Weggooien kan ook.
- Migratie `0006_vision_contrib` (status, source; `created_by` mag leeg zijn bij spelers zonder account).

## [0.17.0] – 2026-12-12

### Toegevoegd
- **Live camera** in de rekenhulp ('🎥 Live camera'): de camera kijkt continu mee (geen foto nodig). Boven elke herkende steen verschijnt een digitale steen in de juiste kleur; daaronder live de beste indeling in stappen, punten t.o.v. de openingsgrens, paren, niet-gebruikte stenen en welke steen je het meest zou helpen. Knop 'Overnemen in de rekenhulp'.
  - Een steen telt pas als hij een paar beelden achter elkaar hetzelfde wordt gezien (stabiel, minder geflikker).
  - Werkt met de gratis geleerde herkenning op de telefoon; niets wordt opgenomen of verstuurd.
- Gemeten op 24 leerfoto's (351 stenen, leave-one-photo-out): getal 81%, kleur 97% bij zelf gevonden stenen.

## [0.16.1] – 2026-12-12

### Verbeterd
- Gratis herkenning gemeten op Murats 19 leerfoto's (294 stenen, elke foto getest met de andere 18): **getal 83% goed, kleur 97% goed** (bij zelf gevonden stenen). Was 78% vóór deze versie.
  - Draairichting per foto: geleerde voorbeelden worden per foto rechtgezet en een nieuwe foto krijgt één richting voor alle stenen → 6/9 bijna niet meer verwisseld.
  - Aantal gaten in het cijfer telt mee (8 heeft er twee, 6 één) → minder 6/8-fouten.
- Leer-tool gokt nu alle stenen van een foto tegelijk (betere gokken).
- Meetscript: `DATA=oqtime-leerdata.json npx vitest run src/lib/vision-local/eval.test.ts`.

## [0.16.0] – 2026-12-12

### Toegevoegd
- **Camera leren** (`/[lang]/admin/vision`, alleen platformbeheer): foto uploaden, de app zet kaders om de gevonden getallen, Murat tikt per steen kleur en getal aan (of sahte okey / geen steen); gemiste stenen toevoegen door op de foto te tikken. Na elke foto doet de app betere gokken. Leervoortgang per getal, lijst met foto's, wissen en alles downloaden (`/api/vision/samples/export`).
- **Gratis herkenning op de telefoon** (`src/lib/vision-local/`): getallen vinden op witte en gele stenen (black-hat), kleur uit de inkt, getal via de geleerde voorbeelden (dichtstbijzijnde buren, alle 4 draairichtingen). Geen AI, geen kosten, de foto verlaat de telefoon niet.
- Rekenhulp: de cameraknop gebruikt de gratis herkenning zodra elk getal 1–13 minstens 3 keer geleerd is; de AI-dienst alleen als reserve als daar een sleutel voor is.
- Tabel `vision_samples` (migratie `0005_vision_samples`), openbaar model `/api/vision/model` (alleen vormkenmerken, geen foto's).

### Gewijzigd
- Instelling 'camera' van de zaak betekent nu 'toegestaan'; of de camera werkt, bepaalt de telefoon (geleerd model of AI-sleutel).

## [0.15.1] – 2026-12-12

### Gewijzigd
- Camera-herkenning afgestemd op echte foto's van Murat (elektrische tafel, witte en gele sets): turquoise/groen = blauw, oranje = geel (groen werd eerder ten onrechte zwart), kuiltje onder het getal om 6/9 en gedraaide stenen te lezen, omgekeerde (lege) stenen negeren, sahte okey met beker/ster/klaver/logo, indicator op de middenschijf en stapels negeren.

### Toegevoegd
- Testset `vision-data/labels.json` (4 foto's, 75 stenen, handmatig gecontroleerd) en meetscript `node scripts/vision-eval.mjs <adres>`. De foto's zelf staan niet in git (openbare repository).

## [0.15.0] – 2026-12-12

### Toegevoegd
- **Camera in de rekenhulp** ('📷 Foto van mijn stenen'): foto van je rek → de stenen (kleur, getal, sahte okey) worden herkend door een AI die afbeeldingen leest (Claude van Anthropic) en in de rekenhulp gezet. De echte okey wordt automatisch joker. Speler controleert en verbetert met een tik.
- Werkt alleen als `ANTHROPIC_API_KEY` is ingesteld bij Hostinger; anders blijft de knop verborgen. `/api/health` toont `camera`.
- Toestemming bij eerste gebruik; foto wordt verkleind, niet opgeslagen en niet gelogd. Max 20 foto's per uur per verbinding.
- Instellingen per zaak: rekenhulp tonen tijdens het spel, en camera toestaan (bijv. uit bij toernooien).
- Code: `src/server/vision/` (herkenning + strenge controle van het antwoord, met tests), `src/app/api/vision/tiles/route.ts`, `src/components/calc/CameraScan.tsx`.

## [0.14.0] – 2026-12-12

### Toegevoegd
- **Mijn spellen** (`/[lang]/account/games`, link op de accountpagina): alle spellen die je met je account speelde, met gespeeld/gewonnen/verloren/gelijk, winstpercentage, zelf uitgegaan en uit met okey.
- **Spel terugkijken** (`/[lang]/games/[id]`): eindstand en alle handen met uitleg per speler. Alleen voor wie meespeelde (met account) of medewerkers van de zaak.
- **Statistieken van de zaak** (`/[lang]/business/[id]/stats`, knop '📊 Statistieken'): tafelsessies, spellen, handen, speeltijd, spelers met account en gastplaatsen, drukte per dag en per uur (tijdzone van de zaak), overzicht per tafel en de laatste spellen. Periode 7/30/90/365 dagen.
- Rekenwerk in `src/server/history/aggregate.ts` (met tests); gegevens in `src/server/history/service.ts`. Geen nieuwe tabellen.

## [0.13.0] – 2026-12-12

### Toegevoegd
- **Team / medewerkers uitnodigen (C4)**: pagina `/[lang]/business/[id]/team` (alleen eigenaar). Uitnodigen per e-mail als Manager of Bediening, in NL/TR/EN. Openstaande uitnodigingen intrekken, rol wijzigen, medewerker verwijderen. Eigenaren zijn hier niet te wijzigen.
- Uitnodigingspagina `/[lang]/invite/[token]`: inloggen of account maken, daarna accepteren. Alleen met het uitgenodigde e-mailadres; accepteren bevestigt ook dat adres. Link 7 dagen geldig, maar één keer te gebruiken.
- Na inloggen of registreren ga je terug naar de pagina waar je vandaan kwam (`?next=`, alleen eigen paden).
- Tabel `business_invites` (migratie `0004_business_invites`). Acties in de auditlog.

## [0.12.0] – 2026-12-12

### Gewijzigd
- Spelregels 101 bevestigd door Murat (zie `docs/SPELREGELS_101.md`). **Uitgaan met paren** verdubbelt nu ook de strafpunten van de anderen (−202 voor de uitgaande speler; niet geopend 404; geopend 33 → 66).

### Toegevoegd
- **Extra hand bij gelijkspel**: na alle handen gelijk → melding 'Gelijkspel' met knop 'Extra hand spelen' (of gewoon de volgende wedstrijd beginnen). Regel `allowTieExtraHand`.
- **Hand niet meetellen**: stapel op en niemand heeft geopend → vinkje in het invoerscherm; de hand telt niet als een van de handen. Regel `allowVoidHand`.
- Beide regels zijn aan/uit te zetten in de instellingen van de zaak.

## [0.11.2] – 2026-12-12

### Gewijzigd
- Mail via **oqtime.app@gmail.com**. Spaties in het app-wachtwoord worden automatisch weggehaald; time-out na 15 s.

### Toegevoegd
- Beheerpagina: blok **E-mail testen** met de huidige instellingen (wachtwoord verborgen, alleen de lengte) en knop **Testmail versturen**, die de fout direct op het scherm toont met uitleg.

## [0.11.1] – 2026-12-12

### Toegevoegd
- Rekenhulp: eerst de **opengedraaide steen** kiezen. De okey is de steen erboven in dezelfde kleur (na 13 komt 1). Tik op de okey-steen in het raster = echte okey (joker, overal te gebruiken); knop 'Sahte okey' = telt als de okey-steen. De opengedraaide steen kan maar 1× in je hand. Knoppen 'Nieuwe ronde' en 'Zonder okey'.

## [0.11.0] – 2026-12-12

### Toegevoegd
- **Alleen de host voert scores in** (keuze in de wachtkamer): de andere spelers volgen het scorebord live en kunnen handen nog wel bevestigen. Is de host 3 minuten weg, dan kan een andere speler het invoeren overnemen (vastgelegd in de auditlog). Kolom `game_sessions.score_entry`, migratie `0003_score_entry`.
- **Rekenhulp** (`/[lang]/calculator` en knop '🧮 Rekenhulp' tijdens het spel): tik je stenen in, de app zoekt de beste indeling in series en sets (met okey als joker) en laat zien of je de openingsgrens haalt en hoeveel paren je hebt. Gebruikt de regels van het spel. Rekenhart: `src/server/game-engine/tiles.ts` (12 tests).

## 0.10.0 · 2026-12-12

- **Spelen met 3 of 4 spelers** (op verzoek van Murat):
  - Met **3 spelers** kan de host meteen starten: **ieder voor zich**.
  - Met **4 spelers** kiest de host: **2 tegen 2** of **ieder voor zich**.
  - Bij ieder voor zich toont het scorebord een totaal per speler; de laagste totaalscore wint de wedstrijd. Alle regels en zaakinstellingen gelden ook hier (zonder teamgenoot wordt niets gewist).
- Engine: `rulesForPlayers`, `allowedModes`, `teamIdsForSeats` (`src/server/game-engine/players.ts`).
- Getest: 158 automatische tests en browsertests met 3 spelers (ieder voor zich), 4 spelers ieder voor zich en 4 spelers in teams.

## 0.9.0 · 2026-12-12

- **Platformbeheerder (Super Admin), eerste versie** (`/nl/admin`, knop "Beheer (platform)" op Mijn account):
  - Wie beheerder is, staat in de omgevingsvariabele `PLATFORM_ADMIN_EMAILS` bij Hostinger (komma-gescheiden). Alleen met een **bevestigd** e-mailadres.
  - Kerncijfers: gebruikers, bevestigd, zaken, tafels, actieve tafels, spellen in de laatste 24 uur.
  - Alle zaken met eigenaar en aantal tafels; een zaak **schorsen** of weer **activeren** (in het logboek). Bij een geschorste zaak kan niemand een spel starten.
  - De nieuwste gebruikers en het logboek (laatste 50 acties).
- Getest: 154 automatische tests en een browsertest (beheerder ziet en mag alles; gewone gebruiker en onbevestigd beheerdersadres niet).

## 0.8.0 · 2026-12-12

- **Instellingen per zaak** (`/nl/business/<id>/settings`, knop ⚙ Instellingen in het dashboard; alleen de eigenaar kan wijzigen):
  - Naam van de zaak.
  - Overname: na hoeveel minuten zonder activiteit, en de reactietijd voor "Wij spelen nog"; wanneer een wachtende sessie vervalt.
  - **Score-bevestiging verplicht** ja/nee: bij "ja" kan de volgende hand pas na bevestiging door een medespeler.
  - **Eigen spelregels 101** (alle waarden en keuzes, met "Standaardregels herstellen"). Nieuwe spellen krijgen een kopie van de regels; lopende spellen houden hun regels.
- **101 Arena-prototype verwijderd** (op verzoek van Murat): `index.html`, de kopie in `public/prototype/` en de link op de startpagina. Bewaard in de branch `archief-101-arena-prototype`.
- Startpagina: de uitgeschakelde knop "Tafel scannen" is vervangen door de uitleg "Scan de QR-code op je tafel met de camera van je telefoon".
- Getest: 152 automatische tests (o.a. regels opschonen en grenzen) en een browsertest: regels aanpassen → nieuw spel gebruikt 150 als straf voor niet openen; bevestiging verplicht blokkeert de volgende hand tot een medespeler bevestigt.

## 0.7.0 · 2026-12-12

- **Spelen aan tafel** (backlog D1–D7, F1–F2), in NL/TR/EN:
  - QR scannen → tafel vrij → **Start als host** (101 Okey · 2 tegen 2). Gasten spelen met alleen een naam; met een account wordt je accountnaam gebruikt.
  - Andere spelers scannen dezelfde QR en **vragen om mee te spelen**; alleen de host ziet de verzoeken en laat toe of weigert. Teamgenoten zitten tegenover elkaar; de host kan met ↑↓ wisselen.
  - **Spel starten** (precies 4 spelers): de tafel wordt vergrendeld, openstaande verzoeken vervallen.
  - **Gedeeld scorebord**: iedere speler kan een hand invoeren of wijzigen; een medespeler kan bevestigen (✓, niet verplicht). Ververst elke 4 seconden. Twee spelers tegelijk krijgen nooit hetzelfde handnummer; een gelijktijdige wijziging geeft een melding in plaats van iets te overschrijven.
  - **Spel beëindigen** door iedere speler: uitslag wordt bewaard, tafel komt vrij.
  - **Tafelovername**: alleen als er minstens 10 minuten geen activiteit was. De spelers krijgen een melding met **"Wij spelen nog"**; zonder reactie binnen 10 minuten kan de nieuwe groep de tafel overnemen. Meer verzoeken maken het niet sneller; na "Wij spelen nog" volgt een wachttijd van 30 minuten.
  - Vertrekt de host vóór de start, dan wordt de volgende speler host. Een wachtende sessie zonder start vervalt na 15 minuten. Je kunt maar aan één tafel tegelijk meedoen.
- **Dashboard**: live tafelstatus (vrij, wacht op spelers, spel bezig, overname gevraagd; kleur + tekst/icoon), aantal spelers, laatste activiteit; **Tafel vrijgeven** met verplichte reden (in het logboek). Vrijgeven raakt nooit rekeningen.
- Database: migratie `0002` (gasten en overname).
- Getest: 149 automatische tests en 17 browserscenario's met 4 tot 7 telefoons tegelijk (zie TEST_PLAN in `docs/SECURITY.md` en hieronder).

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
