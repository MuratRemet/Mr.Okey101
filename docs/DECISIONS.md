# Beslissingen

Per beslissing: wat, waarom, alternatieven, gevolgen, en of hij definitief of voorlopig is.

## D-001 · Eén Next.js-applicatie in de hoofdmap van Mr.Okey101 (voorlopig)

- **Wat:** OQTime is één Next.js-project (website, PWA, later dashboard, admin en API) in de hoofdmap van de repository `MuratRemet/Mr.Okey101`.
- **Waarom:** één codebase is voor één eigenaar met beperkte programmeerkennis het makkelijkst te beheren. Hostinger verwacht `package.json` in de hoofdmap.
- **Alternatieven:** aparte repository `oqtime`; aparte frontend en backend; microservices (afgeraden in de Master Prompt).
- **Gevolgen:** het 101 Arena-prototype staat in dezelfde repository. Het blijft ongewijzigd als `index.html` en heeft een kopie onder `/prototype`.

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
