import { describe, expect, it } from "vitest";
import {
  GameInputError,
  okey101TeamsArena as rules,
  scoreHand,
  scoreMatch,
  scoreSeries,
  type FinishType,
  type HandInput,
  type OpeningState,
  type PlayerHandInput,
} from "./index";

// Tafel: team A = Murat + Ahmet, team B = Mehmet + Hasan.
function player(id: string, teamId: "A" | "B", state: OpeningState = "opened", handSum = 0, okeyLeft = false): PlayerHandInput {
  return { playerId: id, teamId, state, handSum, okeyLeft };
}
function points(result: ReturnType<typeof scoreHand>, id: string) {
  return result.players.find((p) => p.playerId === id)!.points;
}

/** Exacte kopie van calculatePenalty() uit het 101 Arena-prototype (verwijderd in 0.8.0, terug te vinden onder branch archief-101-arena-prototype), ter controle. */
function prototypePenalty(state: "opened" | "pair" | "closed", handSum: number, finish: string, okeyLeft: boolean) {
  let base = state === "closed" ? 202 : handSum || 0;
  if (okeyLeft) base += 101;
  if (state === "pair") base *= 2;
  const mult = ({ normal: 1, okey: 2, devam: 4, elden: 2, eldenokey: 4, eldendevam: 8 } as Record<string, number>)[finish];
  return base * mult;
}

describe("scoreHand – basis", () => {
  it("normale uitgang: uitgaande speler −101, teamgenoot gewist, tegenstanders tellen hun stenen", () => {
    const r = scoreHand(rules, {
      players: [player("murat", "A"), player("ahmet", "A", "opened", 35), player("mehmet", "B", "opened", 40), player("hasan", "B", "opened", 12)],
      finisherId: "murat",
      finishType: "normal",
    });
    expect(points(r, "murat")).toBe(-101);
    expect(points(r, "ahmet")).toBe(0);
    expect(points(r, "mehmet")).toBe(40);
    expect(points(r, "hasan")).toBe(12);
    expect(r.teamTotals).toEqual({ A: -101, B: 52 });
  });

  it("niet geopend = 202, okey in de hand = +101, met paren geopend = ×2", () => {
    const r = scoreHand(rules, {
      players: [player("murat", "A"), player("ahmet", "A"), player("mehmet", "B", "closed", 80), player("hasan", "B", "pairs", 20, true)],
      finisherId: "murat",
      finishType: "normal",
    });
    expect(points(r, "mehmet")).toBe(202); // handSum wordt genegeerd
    expect(points(r, "hasan")).toBe((20 + 101) * 2);
  });

  it.each<[FinishType, number]>([
    ["normal", 1],
    ["okey", 2],
    ["devam", 4],
    ["elden", 2],
    ["eldenOkey", 4],
    ["eldenDevam", 8],
  ])("bitsoort %s vermenigvuldigt straf en bonus met %i", (finishType, m) => {
    const r = scoreHand(rules, {
      players: [player("murat", "A"), player("ahmet", "A", "opened", 50), player("mehmet", "B", "opened", 30), player("hasan", "B", "closed")],
      finisherId: "murat",
      finishType,
    });
    expect(points(r, "murat")).toBe(-101 * m);
    expect(points(r, "mehmet")).toBe(30 * m);
    expect(points(r, "hasan")).toBe(202 * m);
    expect(points(r, "ahmet")).toBe(0);
  });

  it("bonussen uit de regels: okey −202, devam −404, elden devam −808", () => {
    const base: Omit<HandInput, "finishType"> = {
      players: [player("murat", "A"), player("ahmet", "A"), player("mehmet", "B"), player("hasan", "B")],
      finisherId: "murat",
    };
    expect(points(scoreHand(rules, { ...base, finishType: "okey" }), "murat")).toBe(-202);
    expect(points(scoreHand(rules, { ...base, finishType: "devam" }), "murat")).toBe(-404);
    expect(points(scoreHand(rules, { ...base, finishType: "eldenDevam" }), "murat")).toBe(-808);
  });

  it("uitgaan met paren (çiftten bitiş) verdubbelt de bonus: −202, met okey −404", () => {
    const players = [player("murat", "A", "pairs"), player("ahmet", "A"), player("mehmet", "B", "opened", 10), player("hasan", "B", "opened", 10)];
    const normal = scoreHand(rules, { players, finisherId: "murat", finishType: "normal" });
    const okey = scoreHand(rules, { players, finisherId: "murat", finishType: "okey" });
    expect(points(normal, "murat")).toBe(-202);
    expect(points(okey, "murat")).toBe(-404);
    // Bevestigd door Murat: ook de straf van de tegenstanders wordt verdubbeld.
    expect(points(normal, "mehmet")).toBe(20);
  });

  it("voorbeeld Murat: uit met paren → −202; niet geopend 404; geopend met 33 → 66", () => {
    const r = scoreHand(rules, {
      players: [player("murat", "A", "pairs"), player("ahmet", "A"), player("mehmet", "B", "closed"), player("hasan", "B", "opened", 33)],
      finisherId: "murat",
      finishType: "normal",
    });
    expect(points(r, "murat")).toBe(-202);
    expect(points(r, "mehmet")).toBe(404);
    expect(points(r, "hasan")).toBe(66);
  });

  it("met de oude instelling (alleen de bonus) blijft de straf van de anderen ×1", () => {
    const r = scoreHand({ ...rules, pairsFinisherMultipliesPenalties: false }, {
      players: [player("murat", "A", "pairs"), player("ahmet", "A"), player("mehmet", "B", "opened", 10), player("hasan", "B", "opened", 10)],
      finisherId: "murat",
      finishType: "normal",
    });
    expect(points(r, "mehmet")).toBe(10);
  });

  it("geen uitgaande speler: iedereen gewone strafpunten, geen bonus, niets gewist", () => {
    const r = scoreHand(rules, {
      players: [player("murat", "A", "opened", 5), player("ahmet", "A", "closed"), player("mehmet", "B", "opened", 9), player("hasan", "B", "pairs", 4)],
      finisherId: null,
      finishType: "normal",
    });
    expect(r.teamTotals).toEqual({ A: 5 + 202, B: 9 + 8 });
  });
});

describe("scoreHand – extra straffen", () => {
  it("101 per overtreding, niet vermenigvuldigd en niet gewist (standaard)", () => {
    const r = scoreHand(rules, {
      players: [player("murat", "A"), player("ahmet", "A", "opened", 20), player("mehmet", "B", "opened", 10), player("hasan", "B", "opened", 0)],
      finisherId: "murat",
      finishType: "okey",
      extraPenalties: [
        { playerId: "ahmet", kind: "okeyDiscarded" },
        { playerId: "mehmet", kind: "playableTileDiscarded" },
        { playerId: "mehmet", kind: "invalidOpening" },
      ],
    });
    expect(points(r, "ahmet")).toBe(101); // stenen gewist, extra straf blijft
    expect(points(r, "mehmet")).toBe(10 * 2 + 202);
  });

  it("instellingen voor open vraag 3 werken", () => {
    const strict = { ...rules, multiplyExtraPenalties: true, clearExtraPenaltiesOfPartner: true };
    const r = scoreHand(strict, {
      players: [player("murat", "A"), player("ahmet", "A"), player("mehmet", "B"), player("hasan", "B")],
      finisherId: "murat",
      finishType: "devam",
      extraPenalties: [
        { playerId: "ahmet", kind: "okeyDiscarded" },
        { playerId: "mehmet", kind: "sideTileReturned" },
      ],
    });
    expect(points(r, "ahmet")).toBe(0);
    expect(points(r, "mehmet")).toBe(404);
  });
});

describe("scoreHand – zelfde uitkomst als de strafcalculator van het prototype", () => {
  const states: [OpeningState, "opened" | "pair" | "closed"][] = [
    ["opened", "opened"],
    ["pairs", "pair"],
    ["closed", "closed"],
  ];
  const finishes: [FinishType, string][] = [
    ["normal", "normal"],
    ["okey", "okey"],
    ["devam", "devam"],
    ["elden", "elden"],
    ["eldenOkey", "eldenokey"],
    ["eldenDevam", "eldendevam"],
  ];
  for (const [state, protoState] of states)
    for (const [finishType, protoFinish] of finishes)
      for (const okeyLeft of [false, true])
        for (const handSum of [0, 37, 120])
          it(`${state} / ${finishType} / okey=${okeyLeft} / som=${handSum}`, () => {
            const r = scoreHand(rules, {
              players: [player("murat", "A"), player("ahmet", "A"), player("x", "B", state, handSum, okeyLeft), player("hasan", "B")],
              finisherId: "murat",
              finishType,
            });
            expect(points(r, "x")).toBe(prototypePenalty(protoState, handSum, protoFinish, okeyLeft));
          });
});

describe("scoreHand – ongeldige invoer", () => {
  const ok = [player("murat", "A"), player("ahmet", "A"), player("mehmet", "B"), player("hasan", "B")];
  it.each<[string, HandInput]>([
    ["te weinig spelers", { players: ok.slice(0, 3), finisherId: "murat", finishType: "normal" }],
    ["onbekende uitgaande speler", { players: ok, finisherId: "ali", finishType: "normal" }],
    ["uitgaande speler niet geopend", { players: [player("murat", "A", "closed"), ...ok.slice(1)], finisherId: "murat", finishType: "normal" }],
    ["negatieve som", { players: [player("murat", "A", "opened", -5), ...ok.slice(1)], finisherId: "ahmet", finishType: "normal" }],
    ["teams ongelijk", { players: [player("a", "A"), player("b", "A"), player("c", "A"), player("d", "B")], finisherId: "a", finishType: "normal" }],
    ["bitsoort zonder uitgaande speler", { players: ok, finisherId: null, finishType: "okey" }],
  ])("%s → fout", (_, hand) => {
    expect(() => scoreHand(rules, hand)).toThrow(GameInputError);
  });
});

describe("scoreMatch en scoreSeries", () => {
  const winA: HandInput = {
    players: [player("murat", "A"), player("ahmet", "A"), player("mehmet", "B", "opened", 20), player("hasan", "B", "opened", 30)],
    finisherId: "murat",
    finishType: "normal",
  };
  const winB: HandInput = {
    players: [player("murat", "A", "opened", 20), player("ahmet", "A", "opened", 30), player("mehmet", "B"), player("hasan", "B")],
    finisherId: "mehmet",
    finishType: "normal",
  };

  it("wedstrijd is pas klaar na 11 handen; laagste score wint", () => {
    const running = scoreMatch(rules, Array(10).fill(winA));
    expect(running.complete).toBe(false);
    expect(running.winnerTeamId).toBeNull();

    const done = scoreMatch(rules, Array(11).fill(winA));
    expect(done.complete).toBe(true);
    expect(done.teamTotals).toEqual({ A: -101 * 11, B: 50 * 11 });
    expect(done.winnerTeamId).toBe("A");
  });

  it("gelijkspel na 11 handen geeft geen winnaar", () => {
    const tie: HandInput = { ...winA, players: [player("murat", "A", "opened", 10), player("ahmet", "A"), player("mehmet", "B", "opened", 10), player("hasan", "B")], finisherId: null };
    const m = scoreMatch(rules, Array(11).fill(tie));
    expect(m.draw).toBe(true);
    expect(m.winnerTeamId).toBeNull();
  });

  it("meer dan 11 handen → fout", () => {
    expect(() => scoreMatch(rules, Array(12).fill(winA))).toThrow(GameInputError);
  });

  it("serie: wie 2 wedstrijden wint, wint", () => {
    const a = scoreMatch(rules, Array(11).fill(winA));
    const b = scoreMatch(rules, Array(11).fill(winB));
    expect(scoreSeries(rules, [a, b], ["A", "B"])).toEqual({ matchWins: { A: 1, B: 1 }, complete: false, winnerTeamId: null });
    expect(scoreSeries(rules, [a, b, a], ["A", "B"])).toEqual({ matchWins: { A: 2, B: 1 }, complete: true, winnerTeamId: "A" });
  });
});

import { sanitizeRuleSet101 } from "./sanitize";
describe("regels per zaak (sanitize)", () => {
  it("lege invoer = standaardregels", () => {
    expect(sanitizeRuleSet101({})).toEqual(rules);
    expect(sanitizeRuleSet101(null).id).toBe(rules.id);
  });
  it("aangepaste waarde → id 'custom', rest blijft standaard", () => {
    const r = sanitizeRuleSet101({ unopenedPenalty: 150, multiplyUnopenedPenalty: false });
    expect(r.id).toBe("custom");
    expect(r.unopenedPenalty).toBe(150);
    expect(r.multiplyUnopenedPenalty).toBe(false);
    expect(r.okeyLeftPenalty).toBe(rules.okeyLeftPenalty);
  });
  it("onzin en grenzen worden opgevangen", () => {
    const r = sanitizeRuleSet101({ handsPerMatch: 0, pairsOpenerMultiplier: -3, unopenedPenalty: "abc", finishMultipliers: { okey: 999 }, teams: 7, playersPerTeam: 9 });
    expect(r.handsPerMatch).toBe(1);
    expect(r.pairsOpenerMultiplier).toBe(1);
    expect(r.unopenedPenalty).toBe(rules.unopenedPenalty);
    expect(r.finishMultipliers.okey).toBe(64);
    expect(r.teams).toBe(2);
    expect(r.playersPerTeam).toBe(2);
  });
});

import { allowedModes, rulesForPlayers, teamIdsForSeats } from "./players";
describe("spelen met 3 of 4 spelers", () => {
  it("spelvormen per aantal", () => {
    expect(allowedModes(3)).toEqual(["solo"]);
    expect(allowedModes(4)).toEqual(["teams", "solo"]);
    expect(allowedModes(2)).toEqual([]);
    expect(() => rulesForPlayers(rules, "teams", 3)).toThrow();
  });
  it("team-id's per stoel", () => {
    expect(teamIdsForSeats("teams", 4)).toEqual(["A", "B", "A", "B"]);
    expect(teamIdsForSeats("solo", 3)).toEqual(["P1", "P2", "P3"]);
  });
  it("3 spelers ieder voor zich: niemand wordt gewist, laagste wint", () => {
    const r3 = rulesForPlayers(rules, "solo", 3);
    const hand: HandInput = {
      players: [
        { playerId: "a", teamId: "P1", state: "opened", handSum: 0, okeyLeft: false },
        { playerId: "b", teamId: "P2", state: "opened", handSum: 30, okeyLeft: false },
        { playerId: "c", teamId: "P3", state: "closed", handSum: 0, okeyLeft: false },
      ],
      finisherId: "a",
      finishType: "okey",
    };
    const h = scoreHand(r3, hand);
    expect(h.teamTotals).toEqual({ P1: -202, P2: 60, P3: 404 });
    const m = scoreMatch(r3, Array(11).fill(hand));
    expect(m.winnerTeamId).toBe("P1");
    expect(scoreSeries(r3, [m, m], ["P1", "P2", "P3"])).toEqual({ matchWins: { P1: 2, P2: 0, P3: 0 }, complete: true, winnerTeamId: "P1" });
  });
  it("4 spelers ieder voor zich: teamgenoot-regel speelt geen rol", () => {
    const r4 = rulesForPlayers(rules, "solo", 4);
    const h = scoreHand(r4, {
      players: ["a", "b", "c", "d"].map((id, i) => ({ playerId: id, teamId: `P${i + 1}`, state: "opened" as const, handSum: 10, okeyLeft: false })),
      finisherId: "a",
      finishType: "normal",
    });
    expect(h.teamTotals).toEqual({ P1: -101, P2: 10, P3: 10, P4: 10 });
  });
});


describe("hand niet meetellen en extra hand bij gelijkspel", () => {
  const allClosed = (): HandInput => ({ players: [player("a", "A", "closed"), player("b", "A", "closed"), player("c", "B", "closed"), player("d", "B", "closed")], finisherId: null, finishType: "normal" });
  const aWins = (): HandInput => ({ players: [player("a", "A"), player("b", "A"), player("c", "B", "opened", 10), player("d", "B", "opened", 10)], finisherId: "a", finishType: "normal" });
  const cWins = (): HandInput => ({ players: [player("a", "A", "opened", 10), player("b", "A", "opened", 10), player("c", "B"), player("d", "B")], finisherId: "c", finishType: "normal" });
  const short = { ...rules, handsPerMatch: 2 };

  it("stapel op, niemand geopend: hand mag niet meetellen (0 punten, telt niet als hand)", () => {
    const r = scoreHand(rules, { ...allClosed(), voided: true });
    expect(r.teamTotals).toEqual({ A: 0, B: 0 });
    const m = scoreMatch(short, [aWins(), { ...allClosed(), voided: true }]);
    expect(m.handsPlayed).toBe(1);
    expect(m.complete).toBe(false);
  });

  it("stapel op zonder 'niet meetellen': iedereen 202 (geopend telt stenen)", () => {
    const r = scoreHand(rules, allClosed());
    expect(r.teamTotals).toEqual({ A: 404, B: 404 });
  });

  it("niet meetellen kan niet als iemand geopend heeft of uitging, of als het uit staat", () => {
    expect(() => scoreHand(rules, { ...aWins(), voided: true })).toThrow(GameInputError);
    const one = allClosed();
    one.players[0] = player("a", "A", "opened", 5);
    expect(() => scoreHand(rules, { ...one, voided: true })).toThrow(GameInputError);
    expect(() => scoreHand({ ...rules, allowVoidHand: false }, { ...allClosed(), voided: true })).toThrow(GameInputError);
  });

  it("gelijkspel na alle handen: extra hand mag en beslist de wedstrijd", () => {
    const tied = scoreMatch(short, [aWins(), cWins()]);
    expect(tied.draw).toBe(true);
    expect(tied.canPlayExtraHand).toBe(true);
    const decided = scoreMatch(short, [aWins(), cWins(), aWins()]);
    expect(decided.draw).toBe(false);
    expect(decided.winnerTeamId).toBe("A");
    expect(decided.extraHands).toBe(1);
    expect(decided.handsPlayed).toBe(2);
  });

  it("geen extra hand zonder gelijke stand of als het uit staat", () => {
    expect(() => scoreMatch(short, [aWins(), aWins(), cWins()])).toThrow(GameInputError);
    const off = { ...short, allowTieExtraHand: false };
    expect(scoreMatch(off, [aWins(), cWins()]).canPlayExtraHand).toBe(false);
    expect(() => scoreMatch(off, [aWins(), cWins(), aWins()])).toThrow(GameInputError);
  });
});
