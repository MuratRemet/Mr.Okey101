# Deployment

## 1. Website op Hostinger: oqtime.muratremet.com

OQTime is een Node.js-app (Next.js). Hostinger bouwt hem rechtstreeks vanuit GitHub.

**Belangrijk:** `package.json` staat in de **hoofdmap** van de repository. Hostinger zoekt daar; staat hij in een submap, dan mislukt de build met "package.json file not found".

### Stappen in hPanel

1. **Websites → Website toevoegen → Node.js-app** (of "Node.js Web App").
2. Kies **Importeren vanuit GitHub** en selecteer `MuratRemet/Mr.Okey101`.
3. Branch: de branch met OQTime (eerst `oqtime-start`, later `main`).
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
- `https://oqtime.muratremet.com/prototype/101-arena.html` toont het 101 Arena-prototype.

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

Het 101 Arena-prototype (`index.html` in de hoofdmap) wordt mogelijk via GitHub Pages getoond.
Dat bestand blijft daarom ongewijzigd in de hoofdmap staan.
