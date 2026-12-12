import { describe, expect, it } from "vitest";
import { buildBusinessStats, buildPersonalStats, localHourAndDay } from "./aggregate";

const d = (s: string) => new Date(s);

describe("statistieken zaak", () => {
  const sessions = [
    { id: "s1", tableId: "t1", startedAt: d("2026-12-11T19:00:00Z"), endedAt: d("2026-12-11T20:30:00Z"), createdAt: d("2026-12-11T18:55:00Z") },
    { id: "s2", tableId: "t1", startedAt: d("2026-12-12T19:10:00Z"), endedAt: d("2026-12-12T19:40:00Z"), createdAt: d("2026-12-12T19:05:00Z") },
    { id: "s3", tableId: "t2", startedAt: d("2026-12-12T13:00:00Z"), endedAt: d("2026-12-15T13:00:00Z"), createdAt: d("2026-12-12T13:00:00Z") },
    { id: "s4", tableId: "t2", startedAt: null, endedAt: null, createdAt: d("2026-12-12T14:00:00Z") }, // nooit gespeeld
  ];
  const games = [
    { id: "g1", tableSessionId: "s1", status: "finished" as const, hands: 11 },
    { id: "g2", tableSessionId: "s2", status: "abandoned" as const, hands: 3 },
    { id: "g3", tableSessionId: "s3", status: "finished" as const, hands: 5 },
  ];
  const parts = [
    { tableSessionId: "s1", userId: "u1", status: "accepted" },
    { tableSessionId: "s1", userId: null, status: "accepted" },
    { tableSessionId: "s2", userId: "u1", status: "left" },
    { tableSessionId: "s2", userId: null, status: "rejected" },
    { tableSessionId: "s4", userId: "u9", status: "accepted" },
  ];
  const s = buildBusinessStats(sessions, games, parts, "Europe/Amsterdam");

  it("telt alleen sessies waarin een spel is gestart", () => {
    expect(s.sessions).toBe(3);
    expect(s.games).toBe(3);
    expect(s.finishedGames).toBe(2);
    expect(s.hands).toBe(19);
  });
  it("speeltijd: vergeten sessies tellen maximaal 12 uur", () => {
    expect(s.totalMinutes).toBe(90 + 30 + 720);
    expect(s.avgMinutes).toBe(280);
  });
  it("per tafel en unieke spelers", () => {
    expect(s.perTable.find((t) => t.tableId === "t1")).toMatchObject({ sessions: 2, games: 2, hands: 14, minutes: 120 });
    expect(s.accountPlayers).toBe(1);
    expect(s.guestPlayers).toBe(1);
  });
  it("sessie zonder eindtijd: laatste activiteit telt als einde", () => {
    const r = buildBusinessStats([{ id: "x", tableId: "t", startedAt: d("2026-12-12T10:00:00Z"), endedAt: null, lastActivityAt: d("2026-12-12T10:45:00Z"), createdAt: d("2026-12-12T10:00:00Z") }], [{ id: "g", tableSessionId: "x", status: "abandoned", hands: 0 }], [], "Europe/Amsterdam");
    expect(r.totalMinutes).toBe(45);
  });
  it("drukte in de tijdzone van de zaak", () => {
    expect(s.byHour[20]).toBe(2); // 19:00 en 19:10 UTC = 20:00/20:10 in Amsterdam
    expect(s.byHour[14]).toBe(1);
    expect(localHourAndDay(d("2026-12-14T08:00:00Z"), "Europe/Istanbul")).toEqual({ hour: 11, weekday: 0 });
  });
});

describe("persoonlijke statistieken", () => {
  it("winst, verlies, gelijkspel en uitgaan", () => {
    const st = buildPersonalStats([
      { status: "finished", myTeam: "A", winnerTeamId: "A", hasResult: true, myFinishes: 3, myOkeyFinishes: 1, hands: 11 },
      { status: "finished", myTeam: "B", winnerTeamId: "A", hasResult: true, myFinishes: 1, myOkeyFinishes: 0, hands: 11 },
      { status: "abandoned", myTeam: "A", winnerTeamId: null, hasResult: true, myFinishes: 0, myOkeyFinishes: 0, hands: 2 },
      { status: "active", myTeam: "A", winnerTeamId: null, hasResult: false, myFinishes: 1, myOkeyFinishes: 0, hands: 1 },
    ]);
    expect(st).toEqual({ games: 3, won: 1, lost: 1, draws: 1, winRate: 33, hands: 25, finishes: 5, okeyFinishes: 1 });
  });
});
