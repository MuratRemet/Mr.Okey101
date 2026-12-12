# Openstaande taken

## Wacht op Murat

- [x] Claude GitHub App installeren voor `Mr.Okey101`, zodat Claude kan pushen
- [x] Node.js-app aanmaken op Hostinger voor oqtime.muratremet.com (live sinds 12-12-2026)
- [ ] App installeren op Android testen
- [ ] Akkoord geven om `oqtime-start` samen te voegen met `main`
- [ ] Beslissingen 1 tot 5 uit de projectanalyse (spelregels, score-invoer, gasten, pilotzaak, hosting)
- [ ] Conceptafbeeldingen voor de huisstijl aanleveren

## Volgende bouwstappen (Fase 0 → 1)

- [x] Spelregels uit het 101 Arena-prototype vastleggen als eerste regelset voor de Game Engine
- [ ] Murat: open vragen 1 t/m 6 in `docs/SPELREGELS_101.md` beantwoorden
- [ ] Regelset voor klassiek Okey
- [x] Scorebord-demo met aanpasbare regels (0.3.0)
- [ ] Uitleg per hand (breakdown) ook in het Turks en Engels; nu altijd Nederlands
- [ ] Murat: andere/lokale regels uitzoeken; die worden extra regelsets of instellingen
- [ ] Wireframes van de 6 kernschermen
- [x] Database (MySQL bij Hostinger + Drizzle) en het MVP-schema (0.4.0)
- [ ] Murat: MySQL-database aanmaken in hPanel en `DATABASE_URL` instellen (zie `DEPLOYMENT.md` 1b)
- [x] `oqtime-start` samengevoegd met `main` (12-12-2026)
- [ ] Murat: bij Hostinger de branch omzetten naar `main`
- [x] Accounts: registreren, inloggen, e-mail bevestigen, wachtwoord herstellen (0.5.0)
- [ ] Murat: Gmail-app-wachtwoord maken en SMTP-variabelen instellen (zie `DEPLOYMENT.md` 1c)
- [ ] Profiel bewerken (naam, taal, foto), account verwijderen en gegevens exporteren (AVG)
- [ ] Vóór lancering: maildienst met eigen domein in plaats van Gmail
- [x] Zaken, vestigingen, tafels, QR-codes en printvel (0.6.0)
- [x] Medewerkers uitnodigen met een rol (C4, 0.13.0)
- [ ] Zaakgegevens wijzigen (naam, land); vestiging hernoemen; tafel hernoemen
- [x] Spelsessie aan tafel (D1–D7) en dashboardstatus + vrijgeven (F1–F2) (0.7.0)
- [x] Instellingen per zaak: overname-wachttijden, regels 101, score-bevestiging verplicht (0.8.0)
- [x] Super Admin, eerste versie: cijfers, zaken schorsen/activeren, gebruikers, logboek (0.9.0)
- [ ] Murat: `PLATFORM_ADMIN_EMAILS` instellen bij Hostinger
- [x] Super Admin: tweestapsverificatie (0.23.0)
- [x] Super Admin: gebruikers zoeken en blokkeren (0.24.0)
- [x] Account verwijderen en gegevens downloaden (AVG, 0.25.0)
- [ ] Super Admin: support (bijv. gebruiker helpen met e-mail bevestigen)
- [ ] Privacyverklaring (tekst) op de site; bewaartermijnen vastleggen (bijv. logboek, oude sessies opruimen)
- [ ] Murat (optioneel): GitHub Pages uitzetten (Settings → Pages → None), nu het prototype weg is
- [ ] Andere speltypes: 101 individueel, klassiek Okey (regelsets nodig)
- [x] Spelgeschiedenis en statistieken (E6, 0.14.0)
- [ ] Uitleg per hand vertalen (nu altijd Nederlands)
- [ ] Inloggen en registreren
- [ ] Bedrijven, locaties, tafels en QR-codes

## Na 0.11.0
- [x] Instelling per zaak: rekenhulp en camera aan/uit (0.15.0).
- [x] Camera-herkenning via algemene AI (0.15.0). Later: eigen model op openbare fotosets + eigen foto's (licenties checken).
- [x] Rekenhulp: opengedraaide steen → okey en sahte okey (0.11.1).
- [ ] Camera: herkenning meten met `scripts/vision-eval.mjs` zodra `ANTHROPIC_API_KEY` staat; prompt bijstellen op de fouten.
- [ ] Camera: eigen model trainen (Colab-notebook) met openbare fotosets (licentie checken) + Murats foto's met bounding boxes.
- [ ] Camera leren: Murat labelt foto's tot elk getal en elke kleur ±10 voorbeelden heeft (witte én gele set, sahte okeys).
- [ ] Daarna: drempel voor 'te onzeker' (maxDistance) afstellen met de gelabelde foto's.

- [ ] Vrij scorebord: spelers/geschiedenis synchroniseren met het account (nu alleen op het toestel + back-upbestand).
- [x] Vrij scorebord: export als PNG en Excel (0.26.0). Later ook voor het 101-scorebord en spellen aan tafel.

## Reserveringen (na 0.27.0)
- [ ] Aanbetaling / no-show-kosten via Mollie (beslissing betaalprovider)
- [ ] Herinneringsmail een paar uur van tevoren (vraagt een geplande taak op de server)
- [ ] Tafels combineren voor grote groepen
- [ ] Reservering koppelen aan de tafelsessie bij 'Aan tafel'

## Toernooien (na 0.28.0)
- [ ] Uitslag automatisch overnemen van het scorebord aan tafel
- [ ] Toernooi met 4 losse spelers per tafel (iedereen voor zich), Zwitsers systeem
- [ ] Ranglijsten over meerdere toernooien (seizoen) en 'Mijn toernooien' bij het account
- [ ] Mail aan deelnemers bij start/indeling

## Sparen (na 0.29.0)
- [ ] Punten laten verlopen (instelbaar, bijv. na 12 maanden)
- [ ] Stempelkaart-weergave (bijv. 10e thee gratis) als alternatief voor punten
- [ ] Klantcode scannen met de camera aan de bar

## Zaken vinden (na 0.30.0)
- [ ] Kaartweergave en 'in de buurt' (alleen met toestemming voor locatie)
- [ ] Foto's van de zaak (upload, opslag bij Hostinger)
- [ ] Vertaalde beschrijving per taal
- [ ] Duitse vertaling laten nalezen door een moedertaalspreker
