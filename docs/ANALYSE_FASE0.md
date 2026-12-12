# OQTime – Projectanalyse Fase 0

12 december 2026 · Murat Remet

## Samenvatting

OQTime is haalbaar als je klein begint: een MVP met accounts, tafels, QR-sessies, scorebord en een basisdashboard voor de horeca. Bestellen, betalen en de rest komen pas daarna. Er bestaat nog geen code, ontwerp of database. Dit document is het fundament (Fase 0) waarop we stap voor stap gaan bouwen.

De drie belangrijkste adviezen:

1. **Bouw eerst één werkende tafel in één echte zaak.** Pas als spelers daar zonder uitleg een spel kunnen starten en afsluiten, bouwen we verder.
2. **Houd tafel, spelsessie, bezoek, bestelling en rekening strikt gescheiden.** Dit voorkomt later de duurste fouten, zoals een rekening die verdwijnt als een tafel wordt vrijgegeven.
3. **Bouw betalingen niet zelf.** Gebruik een betaalprovider zoals Mollie of Stripe, zodat OQTime nooit zelf klantgeld vasthoudt.

**Legenda in dit document**

- **MVP** = nodig voor de eerste versie in een echte zaak
- **Later** = toekomstige uitbreiding
- **Jouw akkoord nodig** = beslissing die jij moet nemen voordat we verder bouwen

## 1. Bestaande projectstatus

OQTime staat op nul: er is alleen de Master Prompt V1.0. In deze omgeving zijn geen broncode, database, ontwerpen of eerdere OQTime-afspraken gevonden. De conceptafbeeldingen uit sectie 31 zijn niet meegestuurd.

| Onderdeel | Status | Actie |
| --- | --- | --- |
| Visie en requirements | Bestaat (Master Prompt) | Vastleggen in MASTER\_PROJECT\_SPEC.md |
| Conceptafbeeldingen | Genoemd, niet aanwezig | Graag uploaden |
| Broncode | Bestaat niet | Starten in Fase 0 |
| Database | Bestaat niet | Schema ontwerpen (zie 6) |
| Huisstijl en logo | Voorlopig | Later definitief |
| Domeinnaam oqtime.com | Onbekend | Controleren of jij die bezit |
| Hosting | Onbekend | Kiezen (zie 11) |

Je hebt al ervaring met een Next.js-site op Hostinger. Dat helpt: OQTime gebruikt dezelfde basistechniek.

## 2. Vastgestelde requirements

De Master Prompt legt 15 modules vast; zes daarvan horen in de MVP. De rest is uitbreiding die pas komt als de basis stabiel is.

| Module | Kern-eis | Fase |
| --- | --- | --- |
| Player App (PWA) | Account, QR scannen, tafel, scorebord, geschiedenis | MVP |
| QR Table System | Statische QR per tafel, niet-voorspelbare ID, intrekken/vervangen | MVP |
| Game Engine | Okey en 101 Okey, individueel en 2 tegen 2, configureerbare regels | MVP (basis) |
| Score Management | Rondes, totalen, correcties, wijzigingsgeschiedenis, sync | MVP |
| Business Dashboard | Locaties, tafels, QR, actieve spellen, tafel vrijgeven | MVP (basis) |
| Super Admin | Gebruikers, bedrijven, auditlogs | MVP (basis) |
| Ordering System | Menu, bestellen vanaf tafel, statussen | Fase 2 |
| Rekeningbeheer en bonnen | Persoonlijke en tafelrekening, PDF-bon | Fase 2 |
| Payment System | Splitsen, betaallinks, via externe provider | Fase 3 |
| Reservations | Tijdsloten, aanbetaling, no-show | Fase 3 |
| Tournaments | Knock-out, competitie, ranglijsten | Fase 4 |
| Loyalty | Punten, stempelkaart, beloningen | Fase 4 |
| Analytics | Omzet, bezetting, export | Basis in Fase 2, uitgebreid Fase 4 |
| Notifications | In-app, push, e-mail, realtime | Basis in MVP |
| AI Vision en Smart Hardware | Steenherkenning, e-paper, NFC | Fase 5 |

**Harde randvoorwaarden voor alle modules**

- Meertalig vanaf dag 1: Nederlands, Turks, Engels; Duits later toe te voegen
- Meerdere valuta's en tijdzones, multi-tenant (elke zaak ziet alleen eigen data)
- AVG/GDPR, server-side autorisatie, auditlogs
- Het fysieke spel blijft leidend: telefoon mag na de start weg
- Een sessie afsluiten raakt nooit een openstaande rekening

## 3. Ontbrekende informatie en openstaande beslissingen

Vijf beslissingen blokkeren de start van de bouw; de rest kan later. De bovenste vijf heb ik eerst nodig.

| # | Beslissing | Mijn voorstel | Blokkeert |
| --- | --- | --- | --- |
| 1 | Welke Okey- en 101 Okey-regels gelden in de MVP? (puntentelling, strafpunten, okey-bonus, einde spel) | Jij levert de regels van één testzaak; die worden de standaardvariant | Game Engine |
| 2 | Wie voert scores in: iedereen, of één persoon met bevestiging door de rest? | Iedereen mag invoeren, elke ronde wordt door één andere speler bevestigd | Scorebord |
| 3 | Moeten spelers verplicht een account hebben, of mag een gast meedoen? | Gast met alleen een naam mag meedoen; account nodig voor statistieken | Player App |
| 4 | Welke testzaak (pilotlocatie) gebruiken we en hoeveel tafels? | Eén zaak met 4 tot 10 tafels | Planning MVP |
| 5 | Hosting en budget per maand | Vercel of Railway + beheerde PostgreSQL (zie 11) | Ontwikkelomgeving |
| 6 | Reactietijd bij tafelovername | 10 minuten, per zaak instelbaar | Tafelovername |
| 7 | Bedrijfsvorm, KvK, voorwaarden en privacyverklaring | Laten opstellen vóór de pilot | Livegang |
| 8 | Betaalprovider | Beslissen in Fase 3; Mollie past goed bij NL en BE | Fase 3 |
| 9 | Kassasystemen in de pilotzaak | Inventariseren tijdens pilot | Fase 2 en 5 |
| 10 | Prijzen en pakketten | Pas na pilot vastleggen | Commercieel |

**Extra ontbrekende informatie**

- De conceptafbeeldingen voor de huisstijl
- Of je alleen werkt of met andere ontwikkelaars
- Hoeveel uur per week je zelf kunt testen en meekijken
- Of de domeinnaam oqtime.com van jou is

## 4. Haalbaarheidsanalyse

Technisch is de MVP goed haalbaar met standaardtechniek; het grootste risico zit niet in de code maar in adoptie door horeca en spelers. Onderstaande inschatting gaat uit van één ontwikkelaar met AI-ondersteuning en jou als tester.

| Aspect | Oordeel | Toelichting |
| --- | --- | --- |
| Techniek MVP | Goed haalbaar | Accounts, QR, realtime scorebord en dashboard zijn bewezen technieken |
| Tafelovername | Haalbaar, vraagt zorg | Geen bestaande standaard; regels moeten in de praktijk worden getest |
| Bestellen en rekeningen | Haalbaar | Meer randgevallen (wijzigingen, btw, bonnen) |
| Betalingen | Haalbaar via provider | Contract, KYC en fiscale regels per land kosten tijd |
| AI Vision | Onzeker | Stenen herkennen bij wisselend licht en verschillende sets is lastig; pas na marktbewijs |
| Smart hardware | Duur | Productie, voorraad en support; pas bij schaal |
| Adoptie horeca | Grootste risico | Zaken moeten tafels, QR en personeel inrichten; het moet hen tijd of omzet opleveren |
| Adoptie spelers | Middel risico | Scorebord moet sneller zijn dan pen en papier |

**Ruwe doorlooptijd (schatting, geen belofte)**

- Fase 0 Fundament: 2 tot 4 weken
- Fase 1 MVP: 8 tot 12 weken
- Pilot in één zaak: 4 tot 6 weken
- Fase 2 Horeca-integratie: 8 tot 10 weken

Advies: valideer tijdens de pilot of zaken willen betalen voor het dashboard vóór je aan betalingen begint.

## 5. Systeemarchitectuur

OQTime wordt één modulaire applicatie met één database, geen losse microservices. Alle schermen gebruiken dezelfde API, zodat een score, tafelstatus of bestelling overal tegelijk klopt.

> Schema (zie het origineel: https://claude.ai/artifact/78v5Q9ke9DntytMtQo29PY): systeemarchitectuur · 3 lagen, 15 modules

De negen gekleurde modules vormen de MVP; de zes gestippelde volgen in Fase 2 tot 4. Realtime updates (scorebord, tafelstatus, deelnameverzoeken) lopen via een realtime-dienst die de API aanstuurt; de database blijft altijd de bron van waarheid.

**Belangrijke architectuurregels**

- Elke module heeft eigen bestanden in `src/server/<module>` en praat met andere modules alleen via duidelijke functies.
- Alles wat geld of scores raakt, gebeurt in een databasetransactie.
- Elke tabel met bedrijfsdata heeft een `businessId`; de server filtert daar altijd op.
- Hardware en native apps gebruiken later dezelfde API, met eigen apparaat-sleutels.

## 6. Conceptueel ERD-databasemodel

Het model scheidt vier dingen die in de praktijk door elkaar lopen: de fysieke tafel, de bezetting van die tafel, het spel en de rekening. Daardoor kan een tafel worden vrijgegeven zonder dat een spel of rekening verloren gaat.

> Schema (zie het origineel: https://claude.ai/artifact/78v5Q9ke9DntytMtQo29PY): conceptueel ERD · MVP plus geldlaag Fase 2 en 3

Elke pijl betekent "één heeft er meerdere" (één tafel heeft vele sessies), behalve GameSession naar GameResult (precies één). De drie gekleurde entiteiten zijn de kern van het tafelbeheer.

**Waarom TableSession én GameSession?** Een groep kan aan één tafel meerdere spellen na elkaar spelen. TableSession is "deze groep zit aan tafel 7"; GameSession is "één potje Okey". Overname en vrijgeven werken op TableSession.

**Ontwerpregels**

- Elke tabel met bedrijfsdata krijgt `businessId` voor tenant-isolatie.
- Niets wordt hard verwijderd: sessies krijgen een eindstatus, scores krijgen revisies.
- Prijzen worden op OrderItem gekopieerd, zodat latere prijswijzigingen oude bestellingen niet raken.
- Rollen en permissies, AuditLog, SecurityEvent en FeatureFlag staan los van dit schema en zijn ook MVP.
- Toernooien, loyaliteit, reserveringen en hardware komen er in latere fases bij, zoals in de Master Prompt.

## 7. Gebruikersrollen en rechten

Er zijn drie lagen rollen: platform (Super Admin), bedrijf (eigenaar en medewerkers) en sessie (tijdelijke host). Een gebruiker kan tegelijk speler zijn en medewerker bij een zaak; rechten gelden altijd per bedrijf.

| Recht | Speler | Host | Eigenaar | Manager | Bediening | Keuken | Kassa | Toernooi | Super Admin |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Tafel scannen, deelname aanvragen | Ja | Ja | – | – | – | – | – | – | – |
| Speltype kiezen, spelers toelaten | – | Ja (tot start) | – | – | – | – | – | – | – |
| Scores invoeren en bevestigen | Ja (eigen tafel) | Ja | – | – | – | – | – | Ja (toernooi) | – |
| Spel beëindigen initiëren | Ja, met akkoord | Ja | – | – | – | – | – | – | – |
| Locaties, tafels, QR beheren | – | – | Ja | Ja | – | – | – | – | Inzien |
| Tafel vrijgeven of blokkeren | – | – | Ja | Ja | Ja | – | – | – | Ja (support) |
| Medewerkers en rechten | – | – | Ja | Beperkt | – | – | – | – | Inzien |
| Menu en prijzen | – | – | Ja | Ja | – | – | – | – | – |
| Bestellingen verwerken | – | – | Ja | Ja | Ja | Ja | Ja | – | – |
| Rekeningen en betalingen | Eigen | Eigen | Ja | Ja | Inzien | – | Ja | – | Inzien |
| Toernooien organiseren | – | – | Ja | Ja | – | – | – | Ja | – |
| Statistieken bedrijf | – | – | Ja | Ja | – | – | – | – | Geaggregeerd |
| Abonnement | – | – | Ja | – | – | – | – | – | Ja |
| Auditlogs, feature flags, misbruik | – | – | Eigen bedrijf | – | – | – | – | – | Ja |

**Uitgangspunten**

- Rechten worden opgeslagen als losse permissies (bijvoorbeeld `table.release`); een rol is een bundel permissies. Zo kun je later rollen aanpassen zonder code te wijzigen.
- Elke controle gebeurt op de server, nooit alleen in de app.
- De host verliest na de start alle extra rechten behalve het initiëren van beëindiging; valt de host weg, dan mag iedere deelnemer dat ook.
- Super Admin ziet persoonsgegevens alleen bij een geregistreerde supportaanvraag; dat wordt gelogd.

## 8. Benodigde schermen

De MVP heeft ongeveer 16 spelersschermen, 12 dashboardschermen en 6 adminschermen nodig. Het belangrijkste scherm is "Mijn tafel" met het scorebord: daar moet een speler binnen 2 tikken een ronde kunnen invoeren.

**Player App (PWA, mobiel)**

| Scherm | Fase |
| --- | --- |
| Welkom, taalkeuze | MVP |
| Registreren, inloggen, e-mail verifiëren, wachtwoord vergeten | MVP |
| Doorgaan als gast (naam invoeren) | MVP (als besluit 3 = ja) |
| Home (actieve sessie, recente spellen) | MVP |
| QR-scanner | MVP |
| Tafel-landingspagina na scan (zaak, tafel, status) | MVP |
| Nieuwe sessie instellen (host: speltype, individueel/teams, spelers) | MVP |
| Wachtkamer (deelnameverzoeken accepteren/weigeren) | MVP |
| Wachten op goedkeuring (andere speler) | MVP |
| Mijn tafel met scorebord | MVP |
| Ronde invoeren en bevestigen | MVP |
| Spel beëindigen en eindresultaat | MVP |
| Tafel bezet: "Wij willen deze tafel gebruiken" | MVP |
| Overnamemelding: "Wij spelen nog" | MVP |
| Spelgeschiedenis en spel-detail | MVP |
| Profiel, foto, privacy, taal, account verwijderen | MVP |
| Menu, winkelmand, bestelstatus, mijn rekening, bon | Fase 2 |
| Betalen, rekening splitsen | Fase 3 |
| Reserveren, toernooien, loyaliteit, uitgebreide statistieken | Fase 3 en 4 |

**Business Dashboard (responsive web)**

| Scherm | Fase |
| --- | --- |
| Bedrijf registreren en onboarding | MVP |
| Dashboardoverzicht (vrije/bezette tafels, actieve spellen) | MVP |
| Visueel tafeloverzicht met statuskaarten | MVP |
| Tafel-detail (spelers, starttijd, laatste activiteit, vrijgeven met reden) | MVP |
| Locaties beheren | MVP |
| Tafels beheren | MVP |
| QR-codes genereren, downloaden als PDF, intrekken | MVP |
| Spelgeschiedenis van de zaak | MVP |
| Medewerkers uitnodigen en rollen | MVP |
| Instellingen (talen, valuta, tijdzone, overname-reactietijd) | MVP |
| Auditlog eigen zaak | MVP |
| Bedrijfsprofiel | MVP |
| Menubeheer, bestellingen (keukenweergave), rekeningen, omzet | Fase 2 |
| Betalingen, reserveringen | Fase 3 |
| Toernooien, loyaliteit, klanten, abonnement, uitgebreide statistieken | Fase 4 |

**Super Admin (web)**

- Login met tweestapsverificatie (MVP)
- Gebruikers zoeken en blokkeren (MVP)
- Bedrijven en locaties, goedkeuren of schorsen (MVP)
- Platformbrede auditlogs en beveiligingsgebeurtenissen (MVP)
- Feature flags (MVP, eenvoudig)
- Abonnementen, rapportages, support-tickets (later)

Wireframes maak ik als volgende stap als interactief ontwerp, zodra je de schermlijst hebt goedgekeurd.

## 9. QR-sessies en tafelovername

Een QR-scan opent alleen de tafelpagina; toegang tot een spel krijg je pas na goedkeuring door de host. Inactiviteit is een signaal, nooit een automatische beëindiging: een tafel wordt alleen vrij als het spel eindigt, de bezetters niet reageren op een overnameverzoek, of de horeca ingrijpt.

> Schema (zie het origineel: https://claude.ai/artifact/78v5Q9ke9DntytMtQo29PY): tafelstatussen · 5 statussen, overname en vrijgeven

De statussen Gereserveerd en Tijdelijk geblokkeerd komen erbij in Fase 3; ze werken als "Vrij, maar niet voor iedereen".

**Wat er gebeurt bij een scan**

1. De app leest de tafelcode uit `oqtime.com/t/<code>` en controleert of die code actief is (niet ingetrokken).
2. Niet ingelogd? Inloggen of als gast doorgaan; daarna terug naar dezelfde tafel.
3. Tafel **Vrij**: de speler maakt een sessie aan en wordt host.
4. Tafel **Wacht op spelers**: de speler stuurt een deelnameverzoek; de host ziet "Murat wil deelnemen aan Tafel 7".
5. Tafel **Spel bezig**: de speler ziet de knop "Wij willen deze tafel gebruiken".

**Regels voor veilige overname (voorstel)**

- Een nieuwe groep kan altijd een verzoek indienen. Was er de laatste 10 minuten nog activiteit aan tafel (instelbaar per zaak), dan beslist alleen het personeel; anders loopt de procedure hieronder.
- Alle deelnemers van de oude sessie krijgen een melding en hebben 10 minuten (instelbaar) om te tikken op "Wij spelen nog". Eén tik is genoeg om de overname te stoppen.
- Meer verzoeken van meer accounts maken de overname niet sneller.
- Na een gestopte overname kan dezelfde tafel 30 minuten niet opnieuw worden aangevraagd; daarna alleen via personeel.
- Bij overname wordt de oude sessie afgesloten met status "overgenomen" en blijft ze in de geschiedenis. Een openstaande rekening blijft openstaan.
- De horeca ziet elk overnameverzoek live in het dashboard (paarse kaart) en kan altijd zelf beslissen.

**Bescherming tegen bezet houden op afstand**

- Een sessie in "Wacht op spelers" vervalt na 15 minuten zonder start.
- Een gebruiker kan maar één actieve sessie tegelijk hebben.
- Herhaald misbruik wordt gelogd als beveiligingsgebeurtenis en is zichtbaar voor de horeca en Super Admin.

## 10. Beveiligings- en risicoanalyse

Het grootste beveiligingsrisico is misbruik op afstand via een gefotografeerde of doorgestuurde QR-code. Daarom bewijst een scan nooit aanwezigheid: toegang loopt altijd via hostgoedkeuring en een tijdelijke sessie.

| Risico | Kans | Impact | Maatregel | Fase |
| --- | --- | --- | --- | --- |
| Iemand dringt op afstand een sessie binnen | Middel | Middel | Hostgoedkeuring, vergrendeling na start, max. 3 verzoeken per gebruiker per 10 min | MVP |
| Tafel onterecht overnemen | Middel | Hoog | Bezetter kan "Wij spelen nog" zeggen; meerdere nieuwe accounts tellen niet zwaarder; personeel beslist bij twijfel | MVP |
| Vrije tafels op afstand bezet houden | Middel | Middel | Sessie in "Wacht op spelers" vervalt na 15 min zonder start; max. 1 actieve sessie per gebruiker | MVP |
| Scores manipuleren | Middel | Middel | Alleen deelnemers, elke wijziging als revisie met wie en wanneer, bevestiging door andere speler | MVP |
| Data van andere zaak zien (tenant-lek) | Laag | Zeer hoog | Elke query gefilterd op bedrijf, extra databasebeveiliging (row level security), automatische tests | MVP |
| Accountovername | Middel | Hoog | Sterke wachtwoordhash (Argon2), rate limiting, 2FA voor eigenaren en admins | MVP |
| Bestellen namens een ander | Middel | Middel | Bestelling altijd gekoppeld aan ingelogde gebruiker en actieve deelname | Fase 2 |
| Dubbele betaling of webhook | Middel | Hoog | Idempotentiesleutels, webhook-handtekening controleren, status alleen via provider | Fase 3 |
| Rekening verdwijnt bij vrijgeven tafel | Laag | Hoog | Rekening is los van sessie; vrijgeven raakt de rekening nooit | Fase 2 |
| Datalek persoonsgegevens | Laag | Zeer hoog | Dataminimalisatie, versleuteling, back-ups, verwerkersovereenkomsten | MVP |
| Website plat of database kwijt | Laag | Hoog | Dagelijkse back-ups, hersteltest per kwartaal, monitoring | MVP |

**Bedrijfsrisico's**

- Horeca vindt instellen te veel werk: onboarding in minder dan 15 minuten, QR-codes als printklare PDF.
- Spelers blijven pen en papier gebruiken: scorebord moet sneller zijn, gastmodus verlaagt de drempel.
- Regelvarianten verschillen per zaak: regels configureerbaar, nooit hard in de code.
- Juridisch (toernooien met prijzengeld, fiscale bonnen): advies van jurist vóór Fase 3 en 4.

## 11. Aanbevolen technologieën

Ik adviseer de stack uit de Master Prompt te volgen, als één Next.js-applicatie met een aparte realtime-dienst. Eén codebase is voor jou veel makkelijker te beheren dan losse frontend- en backendprojecten.

| Onderdeel | Keuze | Waarom |
| --- | --- | --- |
| Framework | Next.js + React + TypeScript | Spelersapp, dashboard, admin en API in één project |
| Opmaak | Tailwind CSS + shadcn/ui-componenten | Snel consistente, toegankelijke schermen |
| Database | PostgreSQL (beheerd, EU-regio) | Betrouwbaar, transacties, multi-tenant |
| Databasetoegang | Prisma ORM + migrations | Leesbaar schema, veilige queries |
| Inloggen | Auth.js of Better Auth (open source) | E-mailverificatie, sessies, 2FA; geen klantdata bij derde partij |
| Invoercontrole | Zod | Elke invoer op de server gecontroleerd |
| Meertaligheid | next-intl | NL, TR, EN; Duits later met één extra bestand |
| Realtime | Beheerde dienst (Ably of Pusher) of eigen Socket.IO-server | Scorebord en tafelstatus live; keuze hangt af van hosting |
| PWA | Web App Manifest + service worker | Installeerbaar zonder app store |
| QR | `qrcode`-bibliotheek + PDF-export | Printklare QR-kaarten per tafel |
| E-mail | Resend of Postmark | Verificatie- en herstelmails |
| Bestanden | S3-compatibele opslag (bijv. Cloudflare R2) | Profielfoto's, later productfoto's |
| Foutregistratie | Sentry | Fouten zien voordat gebruikers klagen |
| Testen | Vitest (unit), Playwright (end-to-end) | Automatisch testen van alle praktijksituaties |
| Code en deploy | GitHub + GitHub Actions | Elke wijziging automatisch getest |
| Containers | Docker voor lokale database | Gelijke omgeving op elke computer |

**Hosting – jouw akkoord nodig**

| Optie | Voordeel | Nadeel |
| --- | --- | --- |
| Vercel + Neon/Supabase (Postgres) + Ably | Weinig beheer, snel live | Maandkosten groeien met gebruik; realtime extern |
| Railway of Render (app + Postgres + Socket.IO) | Alles op één plek, eigen realtime | Iets meer instellen |
| Hostinger (bestaand account) | Je kent het al | Minder geschikt voor realtime en beheerde Postgres; meer handwerk |

Mijn voorstel: optie 2 voor ontwikkeling en pilot. Prijzen en voorwaarden van deze diensten controleer ik op het moment dat we kiezen.

**Bewust nog niet:** microservices, Kubernetes, native apps, eigen betaalverwerking.

## 12. Ontwikkelroadmap

De MVP kan na ongeveer 3 tot 4 maanden in een echte zaak draaien; alles daarna hangt af van wat de pilot oplevert. Ik heb de roadmap uit de Master Prompt aangehouden en er een pilot met harde poorten aan toegevoegd.

> Schema (zie het origineel: https://claude.ai/artifact/78v5Q9ke9DntytMtQo29PY): roadmap · 6 fases en een pilot, met poorten

De doorlooptijden zijn schattingen voor één ontwikkelaar met AI-hulp en jou als tester; ze worden na Fase 0 bijgesteld. Een poort is een controle: haalt een fase haar poort niet, dan verbeteren we eerst voordat we verder bouwen.

## 13. Geprioriteerde MVP-backlog

De backlog telt 30 items in 6 blokken; P1 moet af voor de pilot, P2 mag tijdens de pilot volgen. Elk blok bouwt voort op het vorige.

| # | Item | Prio | Hangt af van |
| --- | --- | --- | --- |
| A1 | Projectopzet, GitHub, lokale database, CI | P1 | – |
| A2 | Design system basis (kleuren, knoppen, kaarten), light mode | P1 | A1 |
| A3 | Meertaligheid NL/TR/EN opgezet | P1 | A1 |
| A4 | Databaseschema MVP + migrations | P1 | A1 |
| B1 | Registreren, inloggen, e-mailverificatie, wachtwoord vergeten | P1 | A4 |
| B2 | Profiel met naam, foto, taal | P1 | B1 |
| B3 | Gastdeelname met alleen naam | P2 | Besluit 3 |
| B4 | RBAC-permissies en server-side controles | P1 | B1 |
| B5 | Account verwijderen en gegevens exporteren (AVG) | P2 | B1 |
| C1 | Bedrijf registreren, eigenaar wordt Business Owner | P1 | B4 |
| C2 | Locaties en tafels beheren | P1 | C1 |
| C3 | QR genereren, PDF downloaden, intrekken, vervangen | P1 | C2 |
| C4 | Medewerkers uitnodigen met rol | P2 | C1 |
| D1 | Tafel-landingspagina na scan met tafelstatus | P1 | C3 |
| D2 | Sessie aanmaken, eerste speler wordt host | P1 | D1 |
| D3 | Deelnameverzoek, accepteren of weigeren (realtime) | P1 | D2 |
| D4 | Spel starten, deelnemers vastleggen, tafel vergrendelen | P1 | D3 |
| D5 | Spel beëindigen, resultaten opslaan, tafel vrij | P1 | D4 |
| D6 | Automatisch vervallen van niet-gestarte sessies | P1 | D2 |
| D7 | Tafelovername-verzoek en "Wij spelen nog" | P1 | D4 |
| D8 | Host valt weg: rol of beëindiging gaat naar deelnemers | P2 | D4 |
| E1 | Regelset Okey (configureerbaar) | P1 | Besluit 1 |
| E2 | Regelset 101 Okey (configureerbaar) | P1 | Besluit 1 |
| E3 | Scorebord: ronde invoeren, totalen, teams | P1 | E1, D4 |
| E4 | Score bevestigen, corrigeren, revisiegeschiedenis | P1 | E3 |
| E5 | Realtime sync en herstel na verbindingsverlies | P1 | E3 |
| E6 | Spelgeschiedenis en basisstatistieken speler | P2 | D5 |
| F1 | Dashboard: tafeloverzicht met statuskaarten (live) | P1 | D4 |
| F2 | Tafel vrijgeven met waarschuwing en reden, gelogd | P1 | F1 |
| F3 | Super Admin basis met 2FA en auditlogs | P1 | B4 |

**Definitie van "af"** voor elk item: werkt op telefoon en desktop, in drie talen, heeft automatische tests, is gelogd waar nodig, en staat in CHANGELOG.md.

## 14. Project- en mappenstructuur

Eén project met drie gescheiden schermgroepen (speler, zaak, admin) en één gedeelde servermap per module. Zo blijft de bedrijfslogica op één plek, wat de Master Prompt ook vraagt.

```text
oqtime/
├─ docs/                      ← de 12 documenten uit sectie 36
│  ├─ MASTER_PROJECT_SPEC.md
│  ├─ ARCHITECTURE.md, DATABASE_SCHEMA.md, API_DOCUMENTATION.md
│  ├─ SECURITY.md, ROADMAP.md, DECISIONS.md, TEST_PLAN.md, DEPLOYMENT.md
│  └─ TODO.md
├─ prisma/
│  ├─ schema.prisma            ← databaseschema
│  ├─ migrations/
│  └─ seed.ts                  ← demodata, alleen voor ontwikkeling
├─ src/
│  ├─ app/
│  │  ├─ [locale]/
│  │  │  ├─ (player)/         ← spelersapp: home, scan, tafel, profiel
│  │  │  ├─ (business)/       ← dashboard: /business/...
│  │  │  └─ (admin)/          ← super admin: /admin/...
│  │  ├─ t/[tableCode]/       ← QR-landingspagina oqtime.com/t/...
│  │  └─ api/                 ← API-routes en webhooks
│  ├─ server/                  ← alle bedrijfslogica, per module
│  │  ├─ auth/
│  │  ├─ tenancy/             ← bedrijven, locaties, leden, rechten
│  │  ├─ tables/              ← tafels, QR, status
│  │  ├─ sessions/            ← sessies, deelname, overname
│  │  ├─ game-engine/         ← regelsets Okey en 101 Okey
│  │  ├─ scoring/
│  │  ├─ notifications/
│  │  ├─ realtime/
│  │  └─ audit/
│  ├─ components/              ← herbruikbare UI (knoppen, kaarten, scorebord)
│  ├─ i18n/                    ← nl.json, tr.json, en.json
│  └─ lib/                     ← hulpfuncties, databaseverbinding
├─ tests/
│  ├─ unit/
│  └─ e2e/                     ← de 18 praktijksituaties uit sectie 34
├─ public/                    ← iconen, manifest voor de PWA
├─ docker-compose.yml         ← lokale PostgreSQL
├─ .env.example               ← voorbeeld van geheime instellingen (zonder echte waarden)
├─ README.md
└─ CHANGELOG.md
```

Later komen er mappen bij voor `ordering/`, `billing/`, `payments/`, `reservations/`, `tournaments/` en `loyalty/` onder `src/server/`. Pas als een module echt los moet draaien, splitsen we hem af.

## 15. Stappenplan om te starten

De eerste stap ligt bij jou: de vijf beslissingen uit onderdeel 3 nemen. Daarna zet ik het project op en krijg je na elke stap iets wat je zelf kunt openen en testen.

**Wat jij doet**

- [ ] Beslissingen 1 tot 5 uit onderdeel 3 beantwoorden (vooral de spelregels)
- [ ] Conceptafbeeldingen uploaden
- [ ] Een GitHub-account aanmaken (gratis) als je die nog niet hebt
- [ ] Op je computer installeren: Node.js (LTS-versie), Git, Visual Studio Code en Docker Desktop
- [ ] Controleren of oqtime.com van jou is, of een alternatief vastleggen
- [ ] Een pilotzaak benaderen

**Wat ik daarna lever, stap voor stap**

1. Wireframes van de 6 kernschermen (scan, sessie instellen, wachtkamer, scorebord, tafel bezet, dashboard-tafeloverzicht) om samen te testen.
2. De 12 projectdocumenten uit sectie 36, gevuld met dit document als basis.
3. Het startproject (backlog A1 tot A4) met exacte commando's, bijvoorbeeld:
   - `git clone` van jouw repository
   - `docker compose up -d` om de lokale database te starten
   - `npm install` en `npx prisma migrate dev`
   - `npm run dev` en dan `http://localhost:3000` openen
4. Blok B en C: accounts, bedrijf, tafels en printbare QR-codes. Jij test door zelf een zaak en tafel aan te maken.
5. Blok D en E: de volledige spelsessie met scorebord. Jij test met vier telefoons aan een echte tafel.
6. Blok F: dashboard en admin. Daarna is de MVP klaar voor de pilot.

Na elke stap werk ik CHANGELOG.md en TODO.md bij en vraag ik je akkoord voordat we doorgaan.
