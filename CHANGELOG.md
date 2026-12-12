# Changelog

## 0.1.1 · 2026-12-12

- Build op Hostinger hersteld: Turbopack draait Tailwind/PostCSS nu in worker threads (`next.config.ts`), omdat Hostinger lokale verbindingen tijdens de build blokkeert.

## 0.1.0 · 2026-12-12

- Next.js 16-project (TypeScript, Tailwind CSS) opgezet in de hoofdmap van de repository.
- Meertalige startpagina: Nederlands, Turks, Engels (`/nl`, `/tr`, `/en`), met automatische taalkeuze op basis van de browser.
- Installeerbaar als app (PWA): manifest, voorlopige iconen, service worker.
- 101 Arena-prototype bewaard: `index.html` ongewijzigd, en een kopie bereikbaar via `/prototype/101-arena.html`.
- Documentatie: README, `docs/DEPLOYMENT.md` (Hostinger en Android), `docs/DECISIONS.md`, `docs/TODO.md`.
- Overdracht naar Claude Code: `CLAUDE.md`, `docs/MASTER_PROJECT_SPEC.md` (Master Prompt V1.0), `docs/ANALYSE_FASE0.md` (projectanalyse).
