# Spelregels 101 Okey in teams (regelset "101 Arena")

**Status: voorlopig, wacht op bevestiging door Murat.**
Bron: de Turkse toernooiregels in het 101 Arena-prototype (onderdeel "Eşli 101 Turnuva Kuralları"; verwijderd in 0.8.0, terug te vinden in de branch `archief-101-arena-prototype`).
In de code staan deze regels als instellingen in `src/server/game-engine/rulesets/okey101-teams-arena.ts`.

## Opzet

| Onderdeel | Regel |
| --- | --- |
| Spelers | 4 spelers in 2 teams; teamgenoten zitten tegenover elkaar |
| Stenen | 21 per speler, 22 voor de beginnende speler |
| Okey | De steen één hoger dan de indicator |
| Indicator | Telt niet als punten en niet als paar |
| Wedstrijd | 11 handen per wedstrijd |
| Serie | 3 wedstrijden; wie er 2 wint, wint de serie |
| Winnaar van een wedstrijd | Het team met de **laagste** totaalscore (scores zijn strafpunten) |

## Aantal spelers en spelvorm

| Spelers | Spelvorm |
| --- | --- |
| 3 | Ieder voor zich |
| 4 | 2 tegen 2 (teamgenoten tegenover elkaar) of ieder voor zich, naar keuze van de host |

Bij ieder voor zich telt iedereen zijn eigen punten; er is geen teamgenoot, dus de regel "teamgenoot van wie uitgaat krijgt 0" speelt geen rol.

## Openen

- Openen met series of groepen: samen minimaal **101 punten**.
- Openen met paren: minimaal **5 paren**.
- In dezelfde hand niet zowel paren als series openen.
- 12-13-1 is geen geldige serie.
- Verkeerd openen of een ongeldige combinatie: de stenen gaan terug en het team krijgt **101 strafpunten**.

## Punten per hand

| Situatie | Punten |
| --- | --- |
| Speler die niet heeft geopend | **202** |
| Speler die wel heeft geopend | Som van de stenen die nog in de hand zitten |
| Okey blijft in de hand | **+101** extra |
| Speler die met paren heeft geopend | Zijn strafpunten **×2** |
| Teamgenoot van de speler die uitgaat | Zijn strafpunten worden **gewist (0)** |

## Uitgaan (bitsoort) en vermenigvuldigers

De strafpunten van de verliezers worden vermenigvuldigd. De speler die uitgaat krijgt een bonus (punten eraf).

| Bitsoort (Turks) | Betekenis | Straf ×  | Bonus voor de uitgaande speler |
| --- | --- | --- | --- |
| Normal | Normaal uitgaan | ×1 | −101 |
| Okey ile bitiş | Uitgaan door de okey weg te leggen | ×2 | −202 |
| Devam | Uitgaan met "devam" | ×4 | −404 |
| Elden bitme | In één keer uitgaan zonder eerder te openen | ×2 | −202 |
| Elden okey | In één keer uitgaan met de okey | ×4 | −404 |
| Elden devam | In één keer uitgaan met devam | ×8 | −808 |

Uitgaan met paren ("çiftten bitiş"): de bonus wordt verdubbeld (−202; met okey −404).

## Extra straffen (tijdens de hand)

Elk **101 strafpunten**:

- Verkeerd openen of een ongeldige combinatie
- Een zijsteen pakken en weer terugleggen (wie een zijsteen pakt, moet er in dezelfde hand mee openen)
- Een "işlek"-steen weggooien (een steen die op tafel aangelegd kan worden) als de tegenstander dat op tijd meldt
- De okey weggooien (die geldt altijd als işlek)

## Beantwoorde vragen (Murat, 12-12-2026)

Alles hieronder blijft aanpasbaar per zaak (Instellingen → regels) en in de scorebord-demo.

1. **Vermenigvuldiger bij niet openen**: ja. Gaat iemand bijvoorbeeld met de okey uit (×2), dan krijgt wie niet geopend heeft 404 in plaats van 202. (`multiplyUnopenedPenalty: true`)
2. **Uitgaan met paren (çiftten bitiş)**: de uitgaande speler krijgt −202 in plaats van −101, én de punten van de anderen gaan ×2: niet geopend → 404, geopend met 33 → 66. (`pairsFinisherMultipliesPenalties: true`)
3. **Extra straffen**: niet vermenigvuldigd en ze vervallen niet als de teamgenoot uitgaat.
4. **Gelijkspel na alle handen**: gelijkspel mag, maar de spelers kunnen ook kiezen voor een extra hand (knop 'Extra hand spelen'). De extra hand beslist; staat het weer gelijk, dan kan er nog een. (`allowTieExtraHand: true`)
5. **Stapel op, niemand uitgegaan**: wie geopend heeft telt zijn stenen, wie niet geopend heeft krijgt 202. Heeft **niemand** geopend, dan mag je de hand niet meetellen (vinkje 'Hand niet meetellen'); die hand telt dan ook niet als een van de 11 handen. (`allowVoidHand: true`)
6. **Klassiek Okey**: komt later als tweede regelset; Murat stuurt de regels nog.
