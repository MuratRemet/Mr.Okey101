# OQTime

**Okey. Anytime. Anywhere.** Een platform voor fysiek Okey en 101 Okey spelen aan echte tafels in horecazaken.
OQTime verbindt de tafel via een QR-code, houdt de scores bij en krijgt later bestellen, afrekenen, reserveringen en toernooien.

Status: **Fase 0, fundament.** Deze versie is een meertalige startpagina (NL/TR/EN) die je als app kunt installeren (PWA).
De spelfuncties volgen in Fase 1 (MVP).

## Wat staat waar

| Pad | Inhoud |
| --- | --- |
| `index.html` | Het originele **101 Arena-prototype**. Blijft hier staan zodat de bestaande GitHub Pages-pagina blijft werken. |
| `public/prototype/101-arena.html` | Kopie van het prototype, bereikbaar op de OQTime-site via `/prototype/101-arena.html`. |
| `src/app/[lang]/` | Pagina's per taal (`/nl`, `/tr`, `/en`). |
| `src/app/manifest.ts` | App-instellingen (naam, kleuren, iconen) om OQTime op Android en iPhone te installeren. |
| `src/i18n/` | Vertalingen (`nl.json`, `tr.json`, `en.json`) en taalinstellingen. |
| `src/proxy.ts` | Stuurt `/` door naar de taal van de browser. |
| `public/icons/` | Voorlopige app-iconen. |
| `public/sw.js` | Service worker (nodig voor de app-installatie). |
| `src/server/game-engine/` | Spelregels en scoreberekening (getest). |
| `src/server/db/` en `drizzle/` | Databaseschema en migraties. |
| `src/app/api/health/` | Controlepunt `/api/health`. |
| `docs/` | Projectdocumentatie: deployment, beslissingen, takenlijst, schema, spelregels. |

## Lokaal draaien

Je hebt Node.js 22 of nieuwer nodig.

```bash
npm install      # eenmalig: installeert de onderdelen
npm run dev      # start de site op http://localhost:3000
npm run build    # maakt de productieversie (doet Hostinger ook)
npm start        # voert databasemigraties uit (als DATABASE_URL bestaat) en draait de productieversie
npm test         # automatische tests
```

## Techniek

Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4. Database: MySQL (Hostinger) via Drizzle ORM. Tests: Vitest (`npm test`). Later: inloggen, QR-tafels, live scorebord.
Zie `docs/DECISIONS.md` voor de keuzes en waarom.

## Online zetten

Zie `docs/DEPLOYMENT.md` voor Hostinger (`oqtime.muratremet.com`) en de Android-app.
