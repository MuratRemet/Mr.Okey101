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

## Open vragen voor Murat

Deze punten zijn niet eenduidig in de regels. In de code staat de gekozen standaard als instelling, dus aanpassen is één regel werk.

1. **Vermenigvuldiger bij niet openen.** Krijgt een speler die niet heeft geopend altijd precies 202, of ook ×2/×4/×8 als iemand bijvoorbeeld met de okey uitgaat?
   *Standaard nu:* wel vermenigvuldigd, zoals de strafcalculator in het prototype doet (okey-uitgang → 404).
2. **Uitgaan met paren.** Verdubbelt "çiftten bitiş" alleen de bonus, of ook de strafpunten van de tegenstanders?
   *Standaard nu:* alleen de bonus.
3. **Extra straffen (101).** Worden die ook vermenigvuldigd, en vervallen ze als de teamgenoot uitgaat?
   *Standaard nu:* niet vermenigvuldigd en niet gewist.
4. **Gelijkspel na 11 handen.** Wat gebeurt er bij een gelijke totaalscore?
   *Standaard nu:* gelijkspel; geen winnaar voor die wedstrijd.
5. **Hand zonder winnaar** (de stapel is op en niemand gaat uit). Hoe wordt er dan geteld?
   *Standaard nu:* iedereen krijgt zijn gewone strafpunten (×1), niemand krijgt een bonus en niets wordt gewist.
6. **Klassiek Okey** (niet 101). Heb je daar ook vaste regels voor? Die komen als tweede regelset.
