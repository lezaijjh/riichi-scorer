import { describe, expect, it } from "vitest";
import { applyAction, defaultConfig, initialState, replay, roundLabel } from "./engine";
import { basePoints, winPayments } from "./points";
import type { GameAction } from "./types";

const P4 = ["A", "B", "C", "D"];
const P3 = ["A", "B", "C"];
const run = (actions: GameAction[], players = P4, config = defaultConfig(players.length as 3 | 4)) =>
  replay({ config, players, actions });

describe("basePoints", () => {
  const rules = { kiriageMangan: false, kazoeYakuman: true };
  it("computes standard values and limits", () => {
    expect(basePoints(1, 30, 0, rules).base).toBe(240);
    expect(basePoints(3, 30, 0, rules).base).toBe(960);
    expect(basePoints(4, 30, 0, rules).base).toBe(1920);
    expect(basePoints(4, 40, 0, rules)).toEqual({ base: 2000, limit: "满贯" });
    expect(basePoints(6, 30, 0, rules).limit).toBe("跳满");
    expect(basePoints(13, 30, 0, rules).limit).toBe("累计役满");
    expect(basePoints(13, 30, 0, { ...rules, kazoeYakuman: false }).base).toBe(6000);
    expect(basePoints(0, 0, 2, rules).base).toBe(16000);
    expect(basePoints(4, 30, 0, { ...rules, kiriageMangan: true }).base).toBe(2000);
  });
});

describe("winPayments", () => {
  it("rounds ron and tsumo like the standard table", () => {
    expect(winPayments({ base: 960, winner: 1, loser: 2, dealer: 0, playerCount: 4, sanmaTsumoLoss: true }).get(2)).toBe(3900);
    expect(winPayments({ base: 960, winner: 0, loser: 2, dealer: 0, playerCount: 4, sanmaTsumoLoss: true }).get(2)).toBe(5800);
    const t = winPayments({ base: 960, winner: 1, loser: null, dealer: 0, playerCount: 4, sanmaTsumoLoss: true });
    expect([t.get(0), t.get(2), t.get(3)]).toEqual([2000, 1000, 1000]);
  });
  it("supports sanma split tsumo", () => {
    const t = winPayments({ base: 2000, winner: 1, loser: null, dealer: 0, playerCount: 3, sanmaTsumoLoss: false });
    expect([t.get(0), t.get(2)]).toEqual([5000, 3000]);
    const loss = winPayments({ base: 2000, winner: 1, loser: null, dealer: 0, playerCount: 3, sanmaTsumoLoss: true });
    expect([loss.get(0), loss.get(2)]).toEqual([4000, 2000]);
  });
});

describe("game flow", () => {
  it("non-dealer ron rotates the dealer and collects riichi sticks", () => {
    const s = run([
      { type: "win", riichi: [1, 2], wins: [{ winner: 1, loser: 3, han: 3, fu: 30, yakuman: 0 }] },
    ]);
    expect(s.scores).toEqual([25000, 25000 - 1000 + 3900 + 2000, 24000, 25000 - 3900]);
    expect(s.pot).toBe(0);
    expect(s.dealer).toBe(1);
    expect(roundLabel(s.round)).toBe("东2局");
  });

  it("dealer win keeps the dealer and adds honba", () => {
    const s = run([
      { type: "win", riichi: [], wins: [{ winner: 0, loser: null, han: 1, fu: 30, yakuman: 0 }] },
      { type: "win", riichi: [], wins: [{ winner: 0, loser: 2, han: 1, fu: 30, yakuman: 0 }] },
    ]);
    // tsumo 500 all, then ron 1500 + 300 honba
    expect(s.scores).toEqual([25000 + 1500 + 1800, 24500, 24500 - 1800, 24500]);
    expect(s.round).toEqual({ wind: 0, number: 0, honba: 2 });
  });

  it("exhaustive draw pays tenpai and keeps riichi sticks on the table", () => {
    const s = run([{ type: "draw", tenpai: [1], riichi: [1] }]);
    expect(s.scores).toEqual([24000, 25000 - 1000 + 3000, 24000, 24000]);
    expect(s.pot).toBe(1);
    expect(s.dealer).toBe(1);
    expect(s.round.honba).toBe(1);
  });

  it("double ron gives honba and sticks to the first winner after the discarder", () => {
    const start = initialState(defaultConfig(4), P4);
    const withHonba = { ...start, round: { ...start.round, honba: 1 }, pot: 1 };
    const s = applyAction(withHonba, {
      type: "win",
      riichi: [],
      wins: [
        { winner: 1, loser: 3, han: 1, fu: 30, yakuman: 0 },
        { winner: 0, loser: 3, han: 1, fu: 30, yakuman: 0 },
      ],
    });
    // Seat 0 is next after seat 3, so seat 0 gets 1500 + 300 + 1000.
    expect(s.scores[0]).toBe(25000 + 1500 + 300 + 1000);
    expect(s.scores[1]).toBe(25000 + 1000);
    expect(s.scores[3]).toBe(25000 - 1800 - 1000);
    // Dealer won, so dealer stays.
    expect(s.dealer).toBe(0);
  });

  it("finishes a tonpuu after the last east round and applies uma/oka", () => {
    const config = { ...defaultConfig(4), length: "tonpuu" as const };
    const draws: GameAction[] = [0, 1, 2, 3].map(() => ({ type: "draw", tenpai: [], riichi: [] }));
    const s = run(
      [{ type: "win", riichi: [], wins: [{ winner: 2, loser: 3, han: 5, fu: 30, yakuman: 0 }] }, ...draws.slice(1)],
      P4,
      config,
    );
    expect(s.finished).toBe(true);
    expect(s.final!.map((f) => f.seat)).toEqual([2, 0, 1, 3]);
    expect(s.final![0].score).toBe((33000 - 30000) / 1000 + 20 + 20);
    expect(s.final!.reduce((a, f) => a + f.score, 0)).toBeCloseTo(0);
  });

  it("ends on tobi", () => {
    const s = run([{ type: "win", riichi: [], wins: [{ winner: 1, loser: 2, han: 0, fu: 0, yakuman: 1 }] }]);
    expect(s.scores[2]).toBe(25000 - 32000);
    expect(s.finished).toBe(true);
  });

  it("supports pao on tsumo", () => {
    const s = run([
      { type: "win", riichi: [], wins: [{ winner: 1, loser: null, han: 0, fu: 0, yakuman: 1, pao: 3 }] },
    ]);
    expect(s.scores).toEqual([25000, 57000, 25000, -7000]);
  });

  it("handles three-player draws and wind rotation", () => {
    const s = run(
      [
        { type: "draw", tenpai: [0], riichi: [] },
        { type: "draw", tenpai: [], riichi: [] },
        { type: "draw", tenpai: [], riichi: [] },
        { type: "draw", tenpai: [], riichi: [] },
      ],
      P3,
    );
    expect(s.scores).toEqual([37000, 34000, 34000]);
    expect(roundLabel(s.round)).toBe("南1局 4本场");
  });
});
