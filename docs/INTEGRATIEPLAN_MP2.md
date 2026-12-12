# Integratieplan – Master Prompt "Okey Score" (MP2, 12-12-2026)

Murat gaf een tweede master prompt als **extra informatie om het bestaande OQTime te verbeteren** — geen nieuw project.
Het bestaande systeem (`docs/MASTER_PROJECT_SPEC.md`, Next.js-webapp + PWA, MySQL bij Hostinger) blijft leidend.

## Technische keuze: niet overstappen op Python/Kivy

MP2 noemt Python/Kivy en een Windows-.exe. MP2 zegt zelf (sectie 19): *bouw voort op wat er is; stap niet automatisch over*.
OQTime is een **webapp met PWA**: één broncode voor alle apparaten.

| Platform (MP2 §19) | Hoe OQTime dat haalt |
|---|---|
| Windows | Installeren als app via Chrome/Edge ('App installeren'): eigen icoon en venster, geen Python nodig. Een losse .exe is niet nodig. |
| Android | PWA nu al installeerbaar; Play Store via TWA (staat in `docs/DEPLOYMENT.md`, nog te doen). |
| iOS | PWA via Safari 'Zet op beginscherm'; App Store later via een wrapper (vraagt een Mac/Apple-account). |

Een overstap naar Python/Kivy zou alles opnieuw bouwen betekenen. Dat is tegen MP1 en MP2, dus dat doen we niet.

## Vergelijking per onderdeel

Legenda: ✅ aanwezig en werkend · 🔧 aanwezig, verbeteren · ◐ gedeeltelijk · ➕ ontbreekt, integreren · ❓ info/goedkeuring nodig

| MP2 | Onderdeel | Status | Wat we doen |
|---|---|---|---|
| §7 | Individueel 3 en 4 spelers | ✅ | — |
| §7 | Individueel **2 spelers** | ➕ | In het vrije scorebord (0.20.0). Voor 101 aan tafel: ❓ zijn 101-regels voor 2 spelers gewenst? |
| §7 | Paren (2 teams van 2) | ✅ | Teamnamen aanpasbaar maken (vrij scorebord: ja). |
| §7 | 101 Okey | ✅ | Regels bevestigd (D-013). |
| §7 | **Klassiek Okey** | ❓ | Wacht op de regels van Murat. Tot die tijd: vrije puntentelling. |
| §7 | **Handmatige puntentelling / aangepaste regels** | ➕ | Vrij scorebord met rekenmachine (0.20.0). |
| §8 | Scorebord: rondes als rijen, totalen, correcties, leider | 🔧 | Vrij scorebord: vaste koppen, totaalrij altijd zichtbaar, leider gemarkeerd, leeg ≠ 0, ronde verwijderen, ongedaan maken, automatisch opslaan. |
| §9 | **Rekenmachine bij scorecel + Okey-sneltoetsen** | ➕ | Tik op een cel → rekenmachine (+ − × ÷, haakjes, ±, C, ⌫) met aanpasbare sneltoetsen (+10 … ×4); vorige waarde zichtbaar; veilige berekening zonder `eval`. |
| §9 | Rekenhulp stenen (bestaat al) | ✅ | Blijft apart: die rekent stenen, deze rekent punten. |
| §10 | Centrale, aanpasbare spelregels | ✅ | `game-engine` + instellingen per zaak. |
| §11 | Moderne, responsieve UI, touchscreen | 🔧 | Doorlopend; huisstijl behouden. |
| §12 | Navigatie (home, nieuw spel, scorebord, geschiedenis, statistieken, regels, instellingen) | ◐ | Later: vaste onderste navigatiebalk. |
| §13 | Spelersbeheer (avatar, kleur, statistieken) | ✓ | 0.22.0: vaste spelers (naam, kleur, avatar), geschiedenis, statistieken, onderling, per periode, back-up. Op het toestel; koppeling met account later. |
| §14 | Spelgeschiedenis, spel hervatten | ✅/◐ | Aan tafel: ja (0.14.0). Vrij scorebord: automatisch hervatten (0.20.0). |
| §15 | Statistieken | ✅/◐ | Speler en zaak aanwezig; per week/maand en onderlinge resultaten: later. |
| §16 | Eén centrale database, migraties, back-ups | ✅/◐ | MySQL + Drizzle-migraties. Back-ups: via Hostinger (dagelijks); exporteren leerdata bestaat. |
| §17 | NL/TR/EN met centrale vertaalbestanden | ✅ | `src/i18n/*.json`. |
| §18 | **Exporteren en delen** (CSV, PDF, PNG, WhatsApp) | ➕ | Vrij scorebord: CSV, delen (telefoon-deelmenu), afdrukken/PDF (0.20.0). PNG en Excel: 0.26.0. |
| §19 | Windows/Android/iOS | ◐ | Zie tabel boven (PWA). |
| §22 | Online scorebord, meerdere telefoons, QR, toernooi, TV | ✅/➕ | QR + meerdere telefoons: ✅. Toernooi en TV-weergave: later. |
| §23 | `PROJECT_STATUS.md` | ➕ | Toegevoegd in de hoofdmap. |
| §24 | Testen, eerlijk rapporteren | ✅ | Vitest + Playwright; per update gemeld wat echt getest is. |
| §25 | ZIP, install.bat/start.bat | ❓ | Niet nodig: de app draait online en update automatisch via GitHub → Hostinger. Een ZIP van de broncode kan op verzoek. |

## Volgorde

1. **0.20.0** – Vrij scorebord: 2/3/4 spelers of paren, rekenmachine met Okey-sneltoetsen, ongedaan maken, automatisch opslaan, exporteren en delen.
2. Navigatiebalk en spelersbeheer (vaste spelers, kleuren).
3. Statistieken per periode en onderlinge resultaten.
4. Klassiek Okey zodra Murat de regels stuurt.
5. Play Store (TWA).
