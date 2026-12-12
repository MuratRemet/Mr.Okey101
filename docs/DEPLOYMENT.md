# Deployment

## 1. Website op Hostinger: oqtime.muratremet.com

OQTime is een Node.js-app (Next.js). Hostinger bouwt hem rechtstreeks vanuit GitHub.

**Belangrijk:** `package.json` staat in de **hoofdmap** van de repository. Hostinger zoekt daar; staat hij in een submap, dan mislukt de build met "package.json file not found".

### Stappen in hPanel

1. **Websites → Website toevoegen → Node.js-app** (of "Node.js Web App").
2. Kies **Importeren vanuit GitHub** en selecteer `MuratRemet/Mr.Okey101`.
3. Branch: `main`.
4. Instellingen:
   - Framework: **Next.js**
   - Node.js-versie: **22.x**
   - Hoofdmap (root directory): `/` (leeg laten)
   - Build-commando: `npm run build`
   - Startcommando: `npm start`
   - Installatiecommando: `npm install`
5. Domein: kies een subdomein van muratremet.com, namelijk **oqtime.muratremet.com**.
   Staat muratremet.com bij Hostinger, dan maakt hPanel het DNS-record zelf aan.
6. Zet **SSL (HTTPS)** aan. Zonder HTTPS werkt de app-installatie niet.
7. Zet **automatisch deployen bij push** aan.

### Controleren na deploy

- `https://oqtime.muratremet.com` stuurt door naar `/nl`, `/tr` of `/en`.
- `https://oqtime.muratremet.com/manifest.webmanifest` geeft de app-instellingen.
- Op Android in Chrome verschijnt **App installeren** in het menu ⋮.

## 1b. Database (MySQL bij Hostinger)

1. hPanel → **Databases** → **MySQL-databases** (bij de website oqtime.muratremet.com).
2. Maak een nieuwe database, bijvoorbeeld `oqtime`, met een gebruiker, bijvoorbeeld `oqtime`.
   Hostinger zet er zelf een voorvoegsel voor, zoals `u229986571_oqtime`.
   Kies een sterk wachtwoord met **alleen letters en cijfers** (minstens 20 tekens). Leestekens geven problemen in de verbindingsregel.
3. Noteer: databasenaam, gebruikersnaam, wachtwoord en host. De host is bijna altijd `localhost`; hPanel toont hem bij de database.
4. Ga naar de Node.js-app → **Omgevingsvariabelen** en voeg één regel toe:
   `DATABASE_URL=mysql://GEBRUIKERSNAAM:WACHTWOORD@localhost:3306/DATABASENAAM`
5. Implementeer opnieuw (redeploy). Bij het starten maakt de app zelf alle tabellen aan (`scripts/migrate.mjs`).
6. Controleer `https://oqtime.muratremet.com/api/health`. Goed is: `"database":"connected"` en `"migrations":1` (of hoger).
   - `"not_configured"`: de omgevingsvariabele ontbreekt of heeft een typfout in de naam.
   - `"error"`: gebruikersnaam, wachtwoord, host of databasenaam klopt niet. De site blijft wel gewoon werken.
   - `"migrations":0`: de tabellen zijn niet aangemaakt. Kijk in de runtime-logs van Hostinger naar regels met `[migrate]`.

## 1c. E-mail (Gmail) voor bevestigings- en herstelmails

OQTime verstuurt mail via het Gmail-account **oqtime.app@gmail.com**. Gmail staat dat alleen toe met een **app-wachtwoord**.

1. Ga naar https://myaccount.google.com/security en zet **Verificatie in 2 stappen** aan (als dat nog niet zo is).
2. Ga naar https://myaccount.google.com/apppasswords, maak een app-wachtwoord met de naam "OQTime" en kopieer de 16 letters (zonder spaties).
3. Voeg bij de Node.js-app in hPanel deze omgevingsvariabelen toe (elke regel apart: sleutel en waarde):

   | Sleutel | Waarde |
   | --- | --- |
   | `SMTP_HOST` | `smtp.gmail.com` |
   | `SMTP_PORT` | `465` |
   | `SMTP_USER` | `oqtime.app@gmail.com` |
   | `SMTP_PASS` | het app-wachtwoord (16 letters, zonder spaties) |
   | `MAIL_FROM` | `OQTime <oqtime.app@gmail.com>` |
   | `APP_URL` | `https://oqtime.muratremet.com` |

4. Implementeer opnieuw. `/api/health` toont dan `"mail":"configured"`.

### Platformbeheerder

Voeg ook toe: `PLATFORM_ADMIN_EMAILS` = het e-mailadres van je eigen OQTime-account (meerdere adressen met komma's).
Na inloggen met een **bevestigd** e-mailadres verschijnt op "Mijn account" de knop **Beheer (platform)**.
5. Test: maak een account aan op `/nl/account/register` en kijk of de bevestigingsmail aankomt (ook bij spam).

Controle: log in als beheerder, ga naar **Beheer** (`/nl/admin`) en klik op **Testmail versturen**. Een fout verschijnt dan direct op het scherm (bijv. verkeerd app-wachtwoord of poort geblokkeerd → probeer 587). Spaties in het app-wachtwoord worden automatisch weggehaald.

Let op: Gmail is prima voor de pilot, maar heeft een daglimiet en mails komen sneller in spam. Voor de echte lancering is een eigen afzender (bijv. noreply@oqtime.com via een maildienst) beter.

### Tweestapsverificatie (2FA) voor beheerders

Sinds 0.23.0 is het beheer (`/nl/admin`) pas open nadat de beheerder tweestapsverificatie heeft ingesteld en bij het inloggen de code heeft ingevoerd.

1. Installeer op je telefoon **Google Authenticator** of **Microsoft Authenticator** (gratis).
2. Log in op OQTime en open **Mijn account → 🔐 Tweestapsverificatie** (of ga naar `/nl/admin`; je wordt er vanzelf heen gestuurd).
3. Tik op **Tweestapsverificatie instellen**, scan de QR-code met de app en typ de code van 6 cijfers.
4. Je krijgt **10 herstelcodes**. Schrijf ze op of bewaar ze in een wachtwoordmanager. Elke code werkt één keer, voor als je telefoon kwijt is.

Aanbevolen extra omgevingsvariabele bij Hostinger: `TOTP_KEY` = een lange willekeurige tekst (minstens 32 tekens). Dan wordt het 2FA-geheim versleuteld in de database bewaard.
**Let op:** zet `TOTP_KEY` vóórdat je 2FA instelt en verander hem daarna niet meer; anders werkt je app-code niet meer en moet je 2FA opnieuw instellen.

Telefoon én herstelcodes kwijt? Open bij Hostinger **phpMyAdmin**, kies de OQTime-database en voer uit (met jouw e-mailadres):
`UPDATE users SET totp_secret=NULL, totp_enabled_at=NULL, totp_recovery=NULL, totp_last_step=NULL WHERE email='jouw@adres';`
Daarna log je in met alleen je wachtwoord en stel je 2FA opnieuw in.

Noodknop `ADMIN_2FA` = `off` (omgevingsvariabele): het beheer opent dan zonder 2FA voor beheerders die 2FA **nog niet** hebben ingesteld. Alleen tijdelijk gebruiken en daarna weer weghalen.

## 2. Android-app

**Stap A, nu al mogelijk:** OQTime is een PWA. Op Android installeer je hem vanuit Chrome (menu ⋮ → App installeren).
Hij krijgt een eigen icoon en opent zonder adresbalk. Voor de pilot is dat genoeg.

**Stap B, later: Google Play Store.** We verpakken dezelfde website als een *Trusted Web Activity* (TWA)
met Bubblewrap of PWABuilder. Daarvoor nodig:

- een Google Play-ontwikkelaarsaccount (eenmalige registratiekosten bij Google; controleer het actuele bedrag)
- een bestand `public/.well-known/assetlinks.json` dat bewijst dat de app en de website bij elkaar horen
- definitieve iconen, schermafbeeldingen, een privacyverklaring en een beschrijving in de Play Store

Eén codebase blijft zo de website én de Android-app. Een iPhone-app volgt dezelfde aanpak (PWA nu, App Store later).

## 3. GitHub Pages

Het 101 Arena-prototype is in 0.8.0 verwijderd (bewaard in de branch `archief-101-arena-prototype`).
GitHub Pages heeft daardoor niets meer te tonen. Uitzetten: GitHub → repository Mr.Okey101 → **Settings** → **Pages** → bij *Source* kiezen voor **None**.

## 1d. Camera-herkenning van stenen (optioneel)

1. Maak een account op https://console.anthropic.com, zet er tegoed op en maak een API-sleutel (begint met `sk-ant-`).
2. Zet in Hostinger bij de omgevingsvariabelen van de Node.js-app: `ANTHROPIC_API_KEY` = die sleutel. Optioneel: `ANTHROPIC_VISION_MODEL` (standaard `claude-sonnet-5-5`).
3. Opnieuw deployen. `/api/health` toont daarna `"camera":"configured"` en in de rekenhulp verschijnt '📷 Foto van mijn stenen'.
Deel de sleutel nooit in een chat of in de code. Stel in de Anthropic-console eventueel een maandlimiet in.

### Herkenning meten
Zet de testfoto's in `vision-data/photos/` (namen zoals in `vision-data/labels.json`) en voer uit:
`node scripts/vision-eval.mjs https://oqtime.muratremet.com`
Je ziet per foto hoeveel stenen goed zijn, welke gemist zijn en welke verzonnen.

## Realtime (sinds 0.33.0)

De app gebruikt een live-verbinding (`/api/live`, Server-Sent Events). Daarvoor hoef je bij Hostinger niets in te stellen.
Werkt de live-verbinding niet (bijvoorbeeld door een proxy die het tegenhoudt), dan ververst de app vanzelf elke paar seconden, zoals vroeger.
Controle: open een tafel op twee telefoons; een actie op de ene telefoon moet binnen een seconde op de andere te zien zijn.

