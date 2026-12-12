# Changelog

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
