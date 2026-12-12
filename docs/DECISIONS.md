# Beslissingen

Per beslissing: wat, waarom, alternatieven, gevolgen, en of hij definitief of voorlopig is.

## D-001 · Eén Next.js-applicatie in de hoofdmap van Mr.Okey101 (voorlopig)

- **Wat:** OQTime is één Next.js-project (website, PWA, later dashboard, admin en API) in de hoofdmap van de repository `MuratRemet/Mr.Okey101`.
- **Waarom:** één codebase is voor één eigenaar met beperkte programmeerkennis het makkelijkst te beheren. Hostinger verwacht `package.json` in de hoofdmap.
- **Alternatieven:** aparte repository `oqtime`; aparte frontend en backend; microservices (afgeraden in de Master Prompt).
- **Gevolgen:** het 101 Arena-prototype staat in dezelfde repository. Het is in 0.8.0 met toestemming van Murat verwijderd; terug te vinden in de branch `archief-101-arena-prototype`.

## D-002 · Hosting op Hostinger, oqtime.muratremet.com (voorlopig)

- **Wat:** de eerste online versie draait als Node.js-app op Hostinger.
- **Waarom:** er is al een Hostinger-account met een werkende Next.js-site.
- **Alternatieven:** Vercel met Neon, of Railway (zie het analysedocument, onderdeel 11).
- **Gevolgen:** voor realtime (scorebord) en PostgreSQL controleren we in Fase 1 of Hostinger volstaat, of dat we daarvoor een externe dienst nodig hebben.

## D-003 · Android-app eerst als PWA, later via Play Store (voorlopig)

- **Wat:** de website is installeerbaar als app. Een Play Store-versie volgt als Trusted Web Activity.
- **Waarom:** er is geen tweede codebase nodig en updates zijn direct live.
- **Alternatieven:** React Native of Flutter als native app (meer werk en een aparte codebase).

## D-004 · Meertaligheid zonder extra bibliotheek (voorlopig)

- **Wat:** vertalingen staan in JSON-bestanden per taal en de URL bevat de taal (`/nl`, `/tr`, `/en`), volgens de officiële Next.js-handleiding.
- **Waarom:** het is eenvoudig, het bevat geen extra afhankelijkheden en Duits is later met één bestand toe te voegen.
- **Alternatief:** next-intl, als we meervoudsvormen, datums en valuta nodig hebben.

## D-005 · Game Engine als losse rekenmodule met configureerbare regelsets (voorlopig)

- **Wat:** spelregels staan als instellingen (`RuleSet101`) in `src/server/game-engine/rulesets/`. De engine rekent alleen en slaat niets op.
- **Waarom:** de Master Prompt vraagt configureerbare regels en geen vaste variant; lokale varianten verschillen per zaak. Een losse module is ook goed te testen.
- **Alternatieven:** regels direct in de schermen (zoals in het prototype); regels in de database (komt later, als zaken eigen varianten mogen instellen).
- **Gevolgen:** scorebord, dashboard en toernooien gebruiken straks dezelfde berekening. Opgeslagen spellen krijgen de `id` en `version` van de regelset, zodat oude uitslagen kloppen als de regels later wijzigen.

## D-006 · Database: MySQL/MariaDB bij Hostinger (voorlopig)

- **Wat:** de database voor Fase 1 komt bij Hostinger, als MySQL. De Master Prompt noemde PostgreSQL als uitgangspunt.
- **Waarom:** keuze van Murat. Alles staat bij één partij, er is geen extra account nodig en het zit in het bestaande pakket.
- **Alternatieven:** Supabase (PostgreSQL met ingebouwde live updates), Neon met Ably.
- **Gevolgen:** live updates voor het scorebord moeten we zelf regelen. Eerste versie: de app vraagt elke paar seconden de stand op (polling); later eventueel een realtime-dienst. Overstappen naar PostgreSQL blijft mogelijk, omdat Drizzle beide ondersteunt; het schema moet dan wel worden omgezet.

## D-011 · 101 met 3 of 4 spelers (besloten door Murat, 12-12-2026)

- **Wat:** een spel kan starten vanaf 3 spelers. Met 3 spelers is het ieder voor zich; met 4 kiest de host tussen 2 tegen 2 en ieder voor zich.
- **Hoe:** de regels van de zaak worden bij de start aangepast aan het aantal spelers (`rulesForPlayers`): teams = 2×2, solo = elke speler een eigen "team" (P1…P4).
- **Gevolgen:** het scorebord en de uitslag werken met een wisselend aantal teams. Klassiek Okey en spellen met 2 spelers zijn nog niet mogelijk.

## D-010 · Regels en speltijden zijn instelbaar per zaak (besloten, 12-12-2026)

- **Wat:** elke zaak kan de 101-regels, de overnametijden en verplichte score-bevestiging zelf instellen. Een spel bewaart een kopie van de regels bij de start.
- **Waarom:** Murat wil dat regels altijd achteraf aanpasbaar zijn, en lokale varianten verschillen per zaak.
- **Gevolgen:** de standaardregels blijven in `rulesets/okey101-teams-arena.ts`; een zaak met eigen regels krijgt regelset-id `custom`. Invoer wordt altijd op de server opgeschoond (`sanitizeRuleSet101`).

## D-009 · Gasten spelen zonder account; accounts voor extra's (besloten door Murat, 12-12-2026)

- **Wat:** zonder account kun je spelen en scores bijhouden met alleen een naam. Met een account bewaar je spellen en kun je later bestellen, betalen, reserveren en meedoen aan toernooien.
- **Hoe:** een gast wordt herkend aan een willekeurig gast-cookie op het toestel (in de database alleen de hash).
- **Score bevestigen:** een medespeler *kan* een hand bevestigen (✓), maar het is niet verplicht. Later wordt dit een instelling per zaak.
- **Gevolgen:** bestellen en afrekenen (Fase 2/3) vragen straks wel een account.

## D-008 · Eigen accountsysteem met scrypt en Gmail als afzender (voorlopig)

- **Wat:** registreren, inloggen, e-mail bevestigen en wachtwoord herstellen zijn zelf gebouwd. Wachtwoorden worden gehasht met scrypt (ingebouwd in Node.js). De sessie staat in een httpOnly-cookie; in de database staat alleen een hash van het token. Mail gaat voorlopig via Gmail (muratremet@gmail.com) met een app-wachtwoord.
- **Waarom:** er is geen extra dienst nodig, de klantgegevens blijven in de eigen database (AVG), en er zijn geen native programma's die op Hostinger kunnen vastlopen (zoals argon2 of Prisma).
- **Alternatieven:** Auth.js of Better Auth, een externe inlogdienst (Clerk, Supabase Auth), argon2 in plaats van scrypt, een maildienst (Resend, Postmark) in plaats van Gmail.
- **Gevolgen:** de beperking van inlogpogingen zit in het geheugen van het serverproces. Bij meerdere servers moet die naar de database. Gmail heeft een daglimiet: vóór de lancering overstappen naar een maildienst met een eigen domein.

## D-007 · Drizzle ORM in plaats van Prisma (voorlopig)

- **Wat:** de koppeling met de database gaat via Drizzle ORM met de `mysql2`-driver.
- **Waarom:** Prisma 7 heeft een apart programma (schema-engine) nodig dat bij installatie wordt gedownload. Dat was in de ontwikkelomgeving geblokkeerd, en Hostinger blokkeerde eerder ook al iets tijdens de build. Drizzle is puur JavaScript, maakt leesbare SQL-migraties en heeft dit risico niet. Gekozen door Murat op 12-12-2026.
- **Alternatieven:** Prisma (zoals in de Master Prompt), Kysely.
- **Gevolgen:** schema in `src/server/db/schema.ts`, migraties in `drizzle/`, migraties lopen automatisch bij het starten van de server (`src/instrumentation.ts`). Lukt een migratie niet, dan start de site toch en meldt `/api/health` de fout.

## D-012 – Score-invoer door host en rekenhulp (12-12-2026)

- Per spel kiest de host: iedereen voert in (standaard) of alleen de host. Server controleert dit (`hostOnly`). Host 3 minuten weg → andere speler mag overnemen.
- Rekenhulp rekent alleen in de browser met de eigen stenen van de speler; niets wordt opgeslagen op de server (wel lokaal op het toestel).
- Camera-herkenning van stenen: uitgesteld naar Fase 5 (AI Vision). De rekenhulp krijgt dan dezelfde stenenlijst van de camera.
- Later: instelling per zaak om de rekenhulp uit te zetten (bijv. bij toernooien).

## D-013 – Spelregels 101 bevestigd (12-12-2026)

- Murat heeft de open vragen 1–5 beantwoord (zie `docs/SPELREGELS_101.md`). Nieuwe standaard: uit met paren verdubbelt ook de straf van de anderen.
- Gelijkspel blijft mogelijk; spelers kiezen zelf voor een extra hand. Een hand waarin niemand opende mag niet meetellen.
- Lopende spellen houden de regels waarmee ze gestart zijn; nieuwe spellen krijgen de nieuwe standaard.

## D-014 – Medewerkers uitnodigen (12-12-2026)

- Uitnodigen via een e-maillink (256-bit token, alleen de hash in de database, 7 dagen geldig, één keer bruikbaar).
- Accepteren kan alleen met een account met hetzelfde e-mailadres. Omdat de link naar dat adres ging, telt accepteren als e-mailbevestiging.
- Toe te kennen rollen: Manager en Bediening. Eigenaren worden niet via het teamscherm gewijzigd of verwijderd (een zaak heeft altijd een eigenaar). Keuken/Kassa/Toernooi volgen als die functies er zijn.

## D-015 – Spelgeschiedenis en statistieken (12-12-2026)

- Berekend uit de bestaande tabellen; geen aparte statistiektabellen zolang de aantallen klein zijn (pilot).
- Een sessie telt alleen mee als er een spel is gestart. Een vergeten sessie telt maximaal 12 uur speeltijd.
- Privacy: de zaak ziet alleen de namen die spelers aan tafel gebruikten, geen e-mailadressen. Gasten zonder account hebben geen eigen geschiedenis (D-009).

## D-016 – Camera-herkenning via een algemene AI (12-12-2026)

- Murat koos de beste optie: eerst een algemene AI die afbeeldingen leest (Claude van Anthropic), omdat die meteen werkt en ook kleuren en de sahte okey ziet. Kosten: enkele centen per foto.
- Alles achter één functie `recognizeTiles()`. Later kan een eigen model (getraind op openbare Okey-fotosets van Roboflow + eigen foto's) die vervangen zonder het scherm te veranderen. Licenties van fotosets eerst controleren.
- Het antwoord van de AI wordt nooit blind vertrouwd: alleen geldige stenen (4 kleuren, 1–13, max 2 per steen, max 22). De speler controleert altijd zelf.
- Privacy: toestemming vooraf, foto niet bewaard of gelogd. Zaken kunnen camera en rekenhulp uitzetten (eerlijk spel bij toernooien).

## D-017 – Gratis herkenning die Murat zelf leert (12-12-2026)

- Murat wil geen kosten maken zolang niet zeker is dat het systeem aanslaat. Daarom: herkenning op de telefoon zelf, zonder AI-dienst.
- Getallen vinden en kleur bepalen gaat met beeldbewerking; het getal lezen met een algemene cijferlezer (Tesseract) gaf ±60% op zijn foto's. Murat stelde voor de app zelf te leren: met de leer-tool geeft hij per steen kleur en getal aan, en de app herkent nieuwe stenen door te vergelijken met die voorbeelden.
- Foto's van de leer-tool staan in de database (alleen beheer). Het model voor de telefoons bevat alleen kenmerken (24×24 vormpje, inktkleur), geen foto's.
- De AI-optie (D-016) blijft als reserve en kost niets zolang er geen sleutel is.
- 12-12-2026 meting (19 foto's, 294 stenen, leave-one-photo-out): getal 83%, kleur 97%. Grootste resterende fouten: 2↔1, 9↔8, 13↔2. Meer leerfoto's van die getallen helpen het meest.

## D-018 – Live camera zonder AI (12-12-2026)

- Murat wil dat de camera live meekijkt in plaats van een foto te maken. Dat kan alleen gratis met de herkenning op het toestel (D-017): een AI-dienst per beeld zou te duur en te traag zijn.
- Elke ±0,3–1 s wordt een beeld (max 1100 px) herkend; stenen worden over beelden gevolgd en tellen pas na 3 gelijke waarnemingen. De beste indeling (analyzeHand) en de 'meest helpende steen' (alle 52 stenen doorgerekend) worden live getoond.

## D-019 – Leren van gedeelde beelden, met controle (12-12-2026)

- Murat wil dat het systeem blijft leren van echt gebruik. Spelers kunnen een beeld delen; Murat controleert het in de leer-tool voordat het meetelt. Zo komt er geen foute leerdata in en blijft het binnen de AVG (bewuste keuze, doelbinding, geen automatische opslag).

## D-020 – Fase 2 begint met bestellen en afrekenen aan de kassa (12-12-2026)

- Murat koos 'het meest handige': bestellen aan tafel. Online betalen nog niet (geen provider/kosten); afrekenen bij kassa of bediening, vastgelegd als rekening (`bills.method = counter`). Online betalen (Mollie/Stripe) kan later als extra methode.
- Bestellen alleen met bevestigd account (D-009). Bestellingen worden gekoppeld aan de tafel en, als die er is, de lopende tafelsessie.

## D-021 – Master Prompt 2 als verbetering, geen nieuw platform (12-12-2026)

- Murat gaf MP2 ('Okey Score') als extra input; zijn idee blijft hetzelfde. We blijven bij Next.js/PWA (MP2 §19: niet automatisch overstappen). Windows, Android en iPhone via installeerbare PWA; Play Store via TWA later.
- Eerste integratie: vrij scorebord met rekenmachine en sneltoetsen, export/delen, `PROJECT_STATUS.md`. Volgorde verder in `docs/INTEGRATIEPLAN_MP2.md`.

## D-022 – Tweestapsverificatie met TOTP, verplicht voor beheerders (12-12-2026)

- Laatste open punt van F3 (MVP). Gekozen: TOTP-codes uit een gratis authenticator-app (geen sms: kost geld en is minder veilig). Eigen implementatie met `node:crypto`, geen nieuw pakket; getest met de officiële RFC 6238-testvectoren.
- Verplicht voor platformbeheerders (anders blijft `/admin` dicht en wordt de beheerder naar de instelpagina gestuurd). Optioneel voor alle andere accounts, ook zaakeigenaren.
- Met 2FA aan is een sessie pas ingelogd na de code. Herstelcodes voor als de telefoon kwijt is; noodknop `ADMIN_2FA=off` via Hostinger.

## D-023 – Gebruikers blokkeren door platformbeheerder (12-12-2026)

- Blokkeren in plaats van verwijderen: omkeerbaar, data blijft (bijv. spelgeschiedenis van medespelers). Verwijderen op verzoek (AVG) blijft een aparte taak.
- Geblokkeerd = niet inloggen + alle sessies weg. De melding verschijnt pas na een juist wachtwoord, zodat niemand kan uitzoeken welke adressen geblokkeerd zijn.
- Beheerders (via `PLATFORM_ADMIN_EMAILS` of de databasevlag) kunnen niet geblokkeerd worden; jezelf ook niet. Reden komt in `audit_logs`.

## D-024 – Account verwijderen = anonimiseren (12-12-2026)

- AVG art. 15/17/20: iedereen kan zijn gegevens downloaden en zijn account verwijderen, zonder tussenkomst van ons.
- Persoonsgegevens (naam, e-mail, wachtwoord, 2FA, sessies, tokens, lidmaatschappen) worden gewist. Rijen die ook van anderen zijn (spelscores, bestellingen voor de boekhouding) blijven, maar met naam '—' en een niet-bestaand e-mailadres `deleted-<id>@deleted.invalid`.
- Enige eigenaar van een zaak: eerst een andere eigenaar, anders raakt de zaak onbeheerd. Platformbeheerders: eerst uit `PLATFORM_ADMIN_EMAILS` halen.

## D-025 – Reserveringen zonder aanbetaling, los van tafelsessies (12-12-2026)

- Reserveringen zijn een eigen tabel; ze blokkeren een tafel voor een tijdvak, maar starten of stoppen geen tafelsessie (strikte scheiding, werkafspraak 7). Een reservering op een tafel waar gespeeld wordt geeft alleen een melding; het personeel beslist.
- Online boeken alleen met een account met bevestigd e-mailadres (tegen nepboekingen; gast kan zelf annuleren). Telefonisch boeken door de zaak kan zonder account.
- Nog géén aanbetaling of no-show-kosten: dat vraagt een betaalprovider (Mollie, Fase 3, beslissing Murat). Wel status 'Niet gekomen' voor later beleid.
- Tafelkeuze: kleinste passende vrije tafel; tafels combineren voor grote groepen nog niet (personeel kan dat handmatig).

## D-026 – Toernooien: wedstrijd = kant tegen kant, uitslag door de zaak (12-12-2026)

- Elke wedstrijd is kant A tegen kant B; een kant is een paar (101 in teams: 2 tegen 2 aan één tafel) of één speler. Toernooien met 4 losse spelers per tafel (iedereen voor zich) volgen later als daar vraag naar is.
- Uitslagen voert de zaak in (rol eigenaar, manager of 'toernooi'); spelers zien alles live. Koppeling met het digitale scorebord aan tafel (uitslag automatisch overnemen) volgt later.
- Knock-out vraagt altijd een winnaar; competitie mag gelijk eindigen. Alle punten en 'laagste wint' zijn per toernooi instelbaar.
- Geen geld: inleg en prijzen alleen als tekst (juridisch advies nodig voor prijzengeld, zie analyse §11).

## D-027 – Sparen: punten per zaak, alles instelbaar (12-12-2026)

- Murat gaf (nog) geen voorkeur; daarom bepaalt elke zaak zelf de punten (per spel, winst, euro, toernooi) en de beloningen. Standaard staat sparen uit.
- Punten zijn per zaak (geen landelijke punten); boekhouding als plus/min-regels (`loyalty_ledger`), saldo = som. Verdienen is per bron maar één keer mogelijk.
- Alleen spelers met een account sparen. Tegen misbruik: minimum aantal handen per spel en max. spellen per dag. Inwisselen alleen door personeel, met vergrendeling zodat het saldo nooit negatief wordt.
- Klantcode = eerste 8 tekens van een hash van de account-id: niet te raden, geen extra opslag. Punten verlopen (nog) niet.

## D-028 – Openbare gids: zaak kiest zelf, alleen aantallen (12-12-2026)

- Een zaak staat pas in de gids als ze dat zelf aanzet ('opt-in'). Profiel in `businesses.settings.profile` (geen nieuwe tabel).
- Live tafels in de gids = aantallen (vrij/bezet/totaal); vrij = niet geblokkeerd, geen actieve tafelsessie en niet vastgehouden voor een reservering. Nooit namen.
- Zoeken zonder kaart of locatie van de bezoeker (privacy, geen externe kaartdienst); 'Route' opent Google Maps alleen als de bezoeker erop klikt. Kaartweergave en 'in de buurt' (met toestemming voor locatie) kunnen later.

## D-029 – Bedrijfscijfers alleen voor eigenaar en manager (12-12-2026)

- Omzet is gevoelig: nieuw recht `analytics.view` (eigenaar, manager). De bestaande spelstatistieken blijven zichtbaar voor alle medewerkers.
- Omzet = afgerekende rekeningen (`bills`), niet open bestellingen. Alles in de tijdzone van de zaak; periodes per dag (≤31 dagen), week (≤120) of maand.
- Geen externe analysedienst of cookies: alles uit de eigen database.

## D-030 – Realtime met Server-Sent Events, polling als vangnet (12-12-2026)

- SSE in plaats van WebSockets: werkt met gewone HTTP via `next start` bij Hostinger, geen extra dienst nodig. Seintjes zonder inhoud ('veranderd'), zodat er via dit kanaal nooit gegevens of rechten lekken.
- In-memory bus binnen één Node-proces. Bij meerdere serverprocessen (opschalen) is een gedeelde bus nodig (bijv. Redis); tot die tijd vangt het verversen gemiste seintjes op.
- Verbinding sluit na 30 minuten en de browser maakt vanzelf een nieuwe (tegen hangende verbindingen); hartslag elke 25 s.

## D-031 – Foto's in de database, verkleind in de browser (12-12-2026)

- Bij Hostinger wordt de app-map bij elke deploy vervangen; bestanden op schijf zouden dan verdwijnen. Daarom staan foto's als MEDIUMBLOB in MySQL. Door het verkleinen in de browser blijven ze klein (tientallen kB).
- Geen externe opslagdienst nodig. Bij veel zaken/foto's later eventueel naar objectopslag (S3-compatibel) verhuizen.
- Foto-id's zijn willekeurig en nieuw bij elke upload, dus lang cachen is veilig.

