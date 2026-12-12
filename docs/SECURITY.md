# Beveiliging

Overzicht van de maatregelen die nu in OQTime zitten. Bijwerken bij elke nieuwe module.

## Accounts (0.5.0)

| Onderwerp | Maatregel |
| --- | --- |
| Wachtwoorden | scrypt met een eigen salt per gebruiker (`src/server/auth/crypto.ts`); minimaal 10 tekens; bekende zwakke wachtwoorden geweigerd |
| Sessies | Willekeurig token van 256 bits in een httpOnly-, Secure-, SameSite=Lax-cookie; in de database alleen de SHA-256-hash; 30 dagen geldig |
| Links in e-mails | Eenmalig, hash in de database, verificatie 24 uur, herstel 1 uur geldig; het basisadres komt uit `APP_URL`, niet uit het verzoek |
| Raden en spam | Beperking per IP-adres en per e-mailadres (`src/server/auth/rate-limit.ts`) |
| E-mailadressen raden | "Wachtwoord vergeten" geeft altijd hetzelfde antwoord; inloggen duurt even lang voor onbekende adressen |
| Na wachtwoordherstel | Alle sessies van die gebruiker vervallen |
| Logboek | `audit_logs`: registreren, inloggen, bevestigen, herstel aanvragen en uitvoeren |
| Controle op de server | Elke Server Action controleert zelf de invoer en de rechten |
| Geheimen | Alleen in omgevingsvariabelen bij Hostinger, nooit in GitHub (`.env*` staat in `.gitignore`) |

## Zaken en tafels (0.6.0)

| Onderwerp | Maatregel |
| --- | --- |
| Rechten | Per rol vastgelegd in `src/server/business/permissions.ts`; elke Server Action controleert lidmaatschap en recht op de server |
| Tenant-isolatie | Elke tafel, vestiging en QR-code wordt gecontroleerd op `business_id` van de zaak waarin de gebruiker werkt |
| QR-codes | 128 bits willekeurig (22 tekens), alleen actieve codes van niet-verwijderde tafels werken; vervangen trekt de oude in |
| Tafelpagina | Toont alleen zaaknaam, vestiging en tafelnummer; geen gegevens van spelers of andere tafels |
| Zaak aanmelden | Alleen met een bevestigd e-mailadres; maximaal 5 per dag per account |
| Logboek | Aanmaken van zaak, vestiging en tafels, blokkeren, verwijderen en QR vervangen |

## Spelen aan tafel (0.7.0)

| Situatie (Master Prompt sectie 34) | Hoe OQTime het afhandelt | Getest |
| --- | --- | --- |
| Iemand gebruikt een doorgestuurde of gefotografeerde QR | Scannen geeft nooit toegang; de host moet toelaten. Na de start is de tafel dicht | ja |
| Onbekende speler vraagt mee te doen | Alleen de host ziet het verzoek; geweigerden zien dat, en kunnen maximaal 2 keer vragen | ja |
| Tafel op afstand bezet houden | Wachtsessie vervalt na 15 minuten; één actieve tafel per persoon | deels |
| Alle spelers leggen hun telefoon weg | Het spel blijft bestaan; inactiviteit is alleen een signaal | ja |
| Nieuwe groep wil een "verlaten" tafel | Alleen na 10 min stilte; spelers krijgen "Wij spelen nog"; pas na 10 min zonder reactie overnemen; wachttijd 30 min na "Wij spelen nog" | ja |
| Meerdere nieuwe accounts sturen hetzelfde verzoek | Maximaal één open verzoek per tafel; extra verzoeken maken het niet sneller | ja |
| Horeca geeft tafel vrij | Recht `tables.block`, verplichte reden, logboek; spel wordt bewaard als "abandoned" | ja |
| Meerdere spelers voeren tegelijk scores in | Spel wordt vergrendeld tijdens opslaan (`SELECT … FOR UPDATE`) + unieke index; wijzigen met revisienummer | ja |
| Scores manipuleren | Alleen geaccepteerde deelnemers; elke wijziging als revisie bewaard met wie | ja |
| Scores bekijken van andere tafels | Het scorebord is alleen zichtbaar voor deelnemers van die tafel | ja |

## Platformbeheer (0.9.0)

| Onderwerp | Maatregel |
| --- | --- |
| Wie is beheerder | `PLATFORM_ADMIN_EMAILS` (Hostinger, niet in GitHub) of `users.is_platform_admin`; altijd alleen met bevestigd e-mailadres |
| Toegang | `/admin` en elke beheeractie controleren op de server; anderen krijgen "niet gevonden" |
| Gegevens | Alleen wat nodig is: naam, e-mail, bevestigd ja/nee, aanmaakdatum. Geen wachtwoorden of tokens |
| Logboek | Schorsen en activeren van zaken |

## Bekende beperkingen

- Bij registratie meldt de site dat een e-mailadres al bestaat. Dat verraadt dat er een account is; de beperking van het aantal pogingen remt misbruik af.
- De beperking van pogingen zit in het geheugen van het serverproces en begint opnieuw na een herstart.
- Tweestapsverificatie (TOTP, RFC 6238, eigen code zonder externe dienst) sinds 0.23.0. Verplicht voor platformbeheerders, optioneel voor iedereen met een bevestigd e-mailadres. Met 2FA aan telt een sessie pas als ingelogd na de code (`user_sessions.mfa_at`).
  - Codes: ±30 s klokafwijking toegestaan; dezelfde code kan niet twee keer gebruikt worden (`totp_last_step`).
  - Max. 6 foute codes per 10 minuten per account en 30 per IP.
  - 10 herstelcodes, alleen als SHA-256-hash bewaard, elk één keer bruikbaar.
  - Geheim versleuteld met AES-256-GCM als `TOTP_KEY` is ingesteld; anders leesbaar in de database (bekende beperking: zet `TOTP_KEY`).
  - Uitzetten vraagt een geldige code en logt alle apparaten uit. Gebeurtenissen staan in `audit_logs` (`user.2fa_*`).
  - AVG (0.25.0): gegevens downloaden (`/api/account/export`, alleen eigen account, max. 5/uur) en account verwijderen met wachtwoord (anonimiseren, D-024).
  - Reserveringen (0.27.0): online boeken alleen met bevestigd e-mailadres, max. 3 open per gast per zaak, rate limit; beschikbaarheids-API geeft alleen tijden, nooit namen; tafelpagina toont alleen de tijd; dubbele boeking voorkomen met `SELECT … FOR UPDATE` op de zaak.
  - Toernooien (0.28.0): beheer alleen met `tournaments.manage` (server-side); concepten niet openbaar; zelf inschrijven alleen met bevestigd e-mailadres, één inschrijving per account, rate limit, vergrendeling tegen te veel inschrijvingen.
  - Sparen (0.29.0): punten verdienen alleen server-side na echte gebeurtenissen (spel beëindigd, rekening afgerekend, toernooi gestart), uniek per bron; inwisselen/corrigeren alleen met `loyalty.redeem`, saldo gecontroleerd binnen `FOR UPDATE`; alles in `audit_logs`.
  - Foto's (0.35.0): inhoud gecontroleerd op magic bytes (geen SVG/HTML), max. grootte en afmetingen; geserveerd met `X-Content-Type-Options: nosniff` en `Content-Security-Policy: default-src 'none'`.
  - Platformbeheerders kunnen accounts blokkeren (0.24.0): inloggen geweigerd, alle sessies direct ongeldig; niet voor beheerders of jezelf; gelogd in `audit_logs`.
  - Noodknop `ADMIN_2FA=off` (omgevingsvariabele bij Hostinger), zie `docs/DEPLOYMENT.md`.
- Afhankelijkheden: `npm audit` meldt een matig lek in esbuild via drizzle-kit. Dat is alleen een ontwikkeltool en draait niet op de live site.

## Uitnodigingen (0.13.0)
- Alleen de rol met `members.manage` (eigenaar) kan uitnodigen, rollen wijzigen en verwijderen; gecontroleerd in `src/server/business/team.ts`.
- Uitnodigingslink: 256-bit token, alleen de hash opgeslagen, 7 dagen geldig, één keer bruikbaar, intrekbaar. Werkt alleen voor het account met hetzelfde e-mailadres.
- `?next=` na inloggen accepteert alleen eigen paden (`/nl|tr|en/...`), geen andere sites (geen open redirect).
- Maximaal 20 uitnodigingen per dag per gebruiker en 30 openstaande per zaak.

## Camera-herkenning (0.15.0)
- Foto's gaan alleen via de server naar de AI-dienst; de API-sleutel staat alleen in de omgevingsvariabelen van Hostinger.
- Foto's worden niet opgeslagen en niet gelogd (bij een fout alleen de HTTP-status). Max 4 MB, alleen JPEG/PNG/WebP, 20 per uur per IP.
- Toestemming van de speler bij het eerste gebruik (wordt onthouden op het toestel).

## Gedeelde camerabeelden (0.18.0)
- Alleen na een bewuste tik van de speler, met uitleg ('fotografeer alleen je stenen, geen personen'). Niets wordt automatisch opgeslagen.
- Gedeelde beelden komen in een wachtrij die alleen platformbeheer ziet; ze tellen pas mee na controle. Het openbare model bevat geen beelden.
- Limiet: 10 per uur per IP, max 300 wachtende beelden, max ±2 MB per beeld.
