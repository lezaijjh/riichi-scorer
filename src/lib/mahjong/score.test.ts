import { describe, expect, it } from "vitest";
import { basePointsFor, calculateScore, computePayment } from "./score";
import { parseTiles } from "./tiles";
import {
  DEFAULT_RULES,
  type HandInput,
  type Meld,
  type MeldType,
  type Rules,
  type ScoreOutcome,
  type ScoreResult,
  type WinContext,
} from "./types";

const meld = (type: MeldType, s: string): Meld => ({ type, tiles: parseTiles(s) });
const chi = (s: string) => meld("chi", s);
const pon = (s: string) => meld("pon", s);
const minkan = (s: string) => meld("minkan", s);
const ankan = (s: string) => meld("ankan", s);

function ctx(o: Partial<WinContext> = {}): WinContext {
  return {
    tsumo: false,
    riichi: false,
    doubleRiichi: false,
    ippatsu: false,
    haitei: false,
    houtei: false,
    rinshan: false,
    chankan: false,
    tenhou: false,
    chiihou: false,
    roundWind: 1,
    seatWind: 2,
    doraIndicators: [],
    uraDoraIndicators: [],
    kita: 0,
    honba: 0,
    riichiSticks: 0,
    playerCount: 4,
    ...o,
  };
}

function hand(concealed: string, win: string, melds: Meld[] = []): HandInput {
  return { concealed: parseTiles(concealed), winTile: win, melds };
}

function score(concealed: string, win: string, o: Partial<WinContext> = {}, melds: Meld[] = [], rules?: Partial<Rules>) {
  return calculateScore(hand(concealed, win, melds), ctx(o), { ...DEFAULT_RULES, ...rules });
}

function ok(r: ScoreOutcome): ScoreResult {
  if (!r.ok) throw new Error(`expected success, got ${r.code}: ${r.message}`);
  return r;
}

const ids = (r: ScoreResult) => r.yaku.map((y) => y.id).sort();

function expectError(r: ScoreOutcome, code: string) {
  expect(r.ok).toBe(false);
  if (!r.ok) {
    expect(r.code).toBe(code);
    expect(r.message.length).toBeGreaterThan(0);
  }
}

describe("basic han/fu and payments", () => {
  it("riichi pinfu tanyao ron (3 han 30 fu) non-dealer = 3900", () => {
    const r = ok(score("234m456p55p678s23s", "4s", { riichi: true }));
    expect(ids(r)).toEqual(["pinfu", "riichi", "tanyao"]);
    expect(r.han).toBe(3);
    expect(r.fu).toBe(30);
    expect(r.wait).toBe("ryanmen");
    expect(r.payment).toEqual({ ron: 3900, total: 3900 });
    expect(r.limit).toBeNull();
    expect(r.basePoints).toBe(960);
  });

  it("dealer ron 3 han 30 fu = 5800", () => {
    const r = ok(score("234m456p55p678s23s", "4s", { riichi: true, seatWind: 1 }));
    expect(r.isDealer).toBe(true);
    expect(r.payment.ron).toBe(5800);
  });

  it("other side of the ryanmen loses tanyao (2 han 30 fu = 2000)", () => {
    const r = ok(score("234m456p55p678s23s", "1s", { riichi: true }));
    expect(ids(r)).toEqual(["pinfu", "riichi"]);
    expect(r.payment.ron).toBe(2000);
  });

  it("pinfu tsumo is 20 fu: riichi tsumo pinfu tanyao 4 han 20 fu = 1300/2600", () => {
    const r = ok(score("234m456p55p678s23s", "4s", { riichi: true, tsumo: true }));
    expect(ids(r)).toEqual(["menzen-tsumo", "pinfu", "riichi", "tanyao"]);
    expect(r.fu).toBe(20);
    expect(r.fuBreakdown).toEqual([{ label: "副底", fu: 20 }]);
    expect(r.payment).toEqual({ tsumoDealer: 2600, tsumoNonDealer: 1300, total: 5200 });
  });

  it("dealer tsumo: each pays ceil100(2B)", () => {
    const r = ok(score("234m456p55p678s23s", "4s", { riichi: true, tsumo: true, seatWind: 1 }));
    expect(r.payment).toEqual({ tsumoAll: 2600, total: 7800 });
  });

  it("decomposition strings and groups are readable", () => {
    const r = ok(score("234m456p55p678s23s", "4s", { riichi: true }));
    expect([...r.decomposition].sort()).toEqual(["234m", "234s", "456p", "55p", "678s"].sort());
    expect(r.groups?.find((g) => g.containsWinTile)?.tiles).toEqual(["2s", "3s", "4s"]);
  });
});

describe("wait interpretation", () => {
  it("chooses ryanmen (pinfu) over tanki when both are possible", () => {
    const r = ok(score("4566m234p678s234s", "6m"));
    expect(r.wait).toBe("ryanmen");
    expect(ids(r)).toEqual(["pinfu", "tanyao"]);
    expect(r.payment.ron).toBe(2000);
  });

  it("kanchan +2 fu: haku ron 1 han 40 fu = 1300", () => {
    const r = ok(score("13m456p789s555z22s", "2m"));
    expect(r.wait).toBe("kanchan");
    expect(ids(r)).toEqual(["yakuhai-haku"]);
    expect(r.fu).toBe(40);
    expect(r.fuBreakdown.map((f) => f.label)).toContain("嵌张听牌");
    expect(r.payment.ron).toBe(1300);
  });

  it("penchan +2 fu", () => {
    const r = ok(score("12m456p789s555z22s", "3m"));
    expect(r.wait).toBe("penchan");
    expect(r.fu).toBe(40);
  });

  it("tanki +2 fu", () => {
    const r = ok(score("234567m234p678s5s", "5s"));
    expect(r.wait).toBe("tanki");
    expect(ids(r)).toEqual(["tanyao"]);
    expect(r.fu).toBe(40);
    expect(r.payment.ron).toBe(1300);
  });

  it("shanpon ron makes the triplet open (明刻)", () => {
    const r = ok(score("55z22m456p789s123s", "5z"));
    expect(r.wait).toBe("shanpon");
    expect(r.fu).toBe(40); // 20 + 10 + 4 = 34
    expect(r.fuBreakdown.map((f) => f.label)).toContain("明刻（幺九）白");
  });

  it("shanpon tsumo keeps the triplet concealed", () => {
    const r = ok(score("55z22m456p789s123s", "5z", { tsumo: true }));
    expect(r.fu).toBe(30); // 20 + 2 + 8
    expect(ids(r)).toEqual(["menzen-tsumo", "yakuhai-haku"]);
    expect(r.payment).toEqual({ tsumoDealer: 1000, tsumoNonDealer: 500, total: 2000 });
  });
});

describe("fu edge cases", () => {
  it("open pinfu-shape ron is 30 fu", () => {
    const r = ok(score("456p678s55m67s", "5s", {}, [chi("234m")]));
    expect(ids(r)).toEqual(["tanyao"]);
    expect(r.fu).toBe(30);
    expect(r.payment.ron).toBe(1000);
  });

  it("open pinfu-shape tsumo is 22 → 30 fu", () => {
    const r = ok(score("456p678s55m67s", "5s", { tsumo: true }, [chi("234m")]));
    expect(r.fu).toBe(30);
    expect(r.payment).toEqual({ tsumoDealer: 500, tsumoNonDealer: 300, total: 1100 });
  });

  it("double wind pair is 4 fu", () => {
    const r = ok(score("11z234m567p789s45s", "6s", { riichi: true, seatWind: 1, roundWind: 1 }));
    expect(ids(r)).toEqual(["riichi"]);
    expect(r.fuBreakdown).toContainEqual({ label: "连风雀头 東", fu: 4 });
    expect(r.fu).toBe(40);
    expect(r.payment.ron).toBe(2000);
  });

  it("non-yakuhai honor pair allows pinfu", () => {
    const r = ok(score("234m456p678s23s44z", "4s", { seatWind: 2, roundWind: 1 }));
    expect(ids(r)).toContain("pinfu");
  });

  it("yakuhai pair forbids pinfu", () => {
    const r = ok(score("234m456p678s23s22z", "4s", { seatWind: 2, roundWind: 1, riichi: true }));
    expect(ids(r)).toEqual(["riichi"]);
    expect(r.fu).toBe(40);
  });

  it("kan fu values: ankan honor 32, minkan simple 8, no menzen-ron bonus when open", () => {
    // 7899s + 9s reads best as 789s + 9s tanki (+2) rather than 78s ryanmen
    const r = ok(score("234m78s99s", "9s", {}, [ankan("5555z"), minkan("5555p")]));
    expect(ids(r)).toEqual(["yakuhai-haku"]);
    expect(r.wait).toBe("tanki");
    expect(r.fuBreakdown).toEqual([
      { label: "副底", fu: 20 },
      { label: "暗杠（幺九）白", fu: 32 },
      { label: "明杠（中张）五筒", fu: 8 },
      { label: "单骑听牌", fu: 2 },
    ]);
    expect(r.fu).toBe(70);
    expect(r.payment.ron).toBe(2300);
  });

  it("chiitoitsu is fixed 25 fu", () => {
    const r = ok(score("1122m3344p5566s7z", "7z", { riichi: true }));
    expect(ids(r)).toEqual(["chiitoitsu", "riichi"]);
    expect(r.fu).toBe(25);
    expect(r.payment.ron).toBe(3200);
  });

  it("chiitoitsu tanyao tsumo 4 han 25 fu = 1600/3200", () => {
    const r = ok(score("2244m3366p5588s4p", "4p", { tsumo: true }));
    expect(ids(r)).toEqual(["chiitoitsu", "menzen-tsumo", "tanyao"]);
    expect(r.payment).toEqual({ tsumoDealer: 3200, tsumoNonDealer: 1600, total: 6400 });
  });

  it("sanankou tanki ron 3 han 50 fu = 6400", () => {
    const r = ok(score("222m333p444s678s7p", "7p"));
    expect(ids(r)).toEqual(["sanankou", "tanyao"]);
    expect(r.fu).toBe(50);
    expect(r.payment.ron).toBe(6400);
  });

  it("ron on shanpon breaks sanankou", () => {
    const r = ok(score("222m333p44s678s77p", "4s"));
    expect(ids(r)).toEqual(["tanyao"]);
    expect(r.fu).toBe(40);
    expect(r.payment.ron).toBe(1300);
  });

  it("tsumo on shanpon keeps sanankou (mangan)", () => {
    const r = ok(score("222m333p44s678s77p", "4s", { tsumo: true }));
    expect(ids(r)).toEqual(["menzen-tsumo", "sanankou", "tanyao"]);
    expect(r.limit).toBe("mangan");
    expect(r.payment).toEqual({ tsumoDealer: 4000, tsumoNonDealer: 2000, total: 8000 });
  });
});

describe("standard yaku", () => {
  it("ryanpeikou beats chiitoitsu", () => {
    const r = ok(score("112233m445566p7s", "7s"));
    expect(ids(r)).toEqual(["ryanpeikou"]);
    expect(r.fu).toBe(40);
    expect(r.payment.ron).toBe(5200);
  });

  it("iipeikou", () => {
    const r = ok(score("112233m456p678s5s", "5s"));
    expect(ids(r)).toEqual(["iipeikou"]);
  });

  it("iipeikou is closed only", () => {
    expectError(score("112233m456p5s", "5s", {}, [chi("678s")]), "no-yaku");
  });

  it("open tanyao respects kuitan", () => {
    expect(ok(score("456p678s55m67s", "5s", {}, [chi("234m")])).han).toBe(1);
    expectError(score("456p678s55m67s", "5s", {}, [chi("234m")], { kuitan: false }), "no-yaku");
  });

  it("seat + round wind triplet counts twice", () => {
    const r = ok(score("111z234m567p789s5s", "5s", { seatWind: 1, roundWind: 1 }));
    expect(ids(r)).toEqual(["round-wind", "seat-wind"]);
    expect(r.han).toBe(2);
    expect(r.fu).toBe(40);
    expect(r.payment.ron).toBe(3900);
  });

  it("dragons", () => {
    const r = ok(score("666z777z234m55p67p", "8p"));
    expect(ids(r)).toEqual(["yakuhai-chun", "yakuhai-hatsu"]);
  });

  it("chanta 2 han 40 fu = 2600", () => {
    const r = ok(score("123m789p999s44z78s", "9s"));
    expect(ids(r)).toEqual(["chanta"]);
    expect(r.payment.ron).toBe(2600);
  });

  it("junchan 3 han 40 fu = 5200", () => {
    const r = ok(score("123m789p999s11p78s", "9s"));
    expect(ids(r)).toEqual(["junchan"]);
    expect(r.payment.ron).toBe(5200);
  });

  it("open chanta is 1 han (kuisagari)", () => {
    const r = ok(score("789p999s44z78s", "9s", {}, [chi("123m")]));
    expect(r.yaku).toContainEqual(expect.objectContaining({ id: "chanta", han: 1 }));
  });

  it("ittsu closed 2 han / open 1 han", () => {
    expect(ok(score("123456789m234p5s", "5s")).payment.ron).toBe(2600);
    const open = ok(score("123456m234p5s", "5s", {}, [chi("789m")]));
    expect(ids(open)).toEqual(["ittsu"]);
    expect(open.fu).toBe(30);
    expect(open.payment.ron).toBe(1000);
  });

  it("sanshoku + pinfu, and junchan on the other wait", () => {
    const low = ok(score("123m123p123s99m78s", "6s"));
    expect(ids(low)).toEqual(["pinfu", "sanshoku"]);
    expect(low.payment.ron).toBe(3900);
    const r = ok(score("123m123p123s99m78s", "9s"));
    expect(ids(r)).toEqual(["junchan", "pinfu", "sanshoku"]);
    expect(r.limit).toBe("haneman");
    expect(r.payment.ron).toBe(12000);
  });

  it("open sanshoku + junchan (kuisagari) 3 han 30 fu = 3900", () => {
    const r = ok(score("123m123p99m78s", "9s", {}, [chi("123s")]));
    expect(r.yaku).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: "sanshoku", han: 1 }),
        expect.objectContaining({ id: "junchan", han: 2 }),
      ]),
    );
    expect(r.fu).toBe(30);
    expect(r.payment.ron).toBe(3900);
  });

  it("sanshoku doukou", () => {
    const r = ok(score("222m222p222s456m7p", "7p"));
    expect(ids(r)).toEqual(["sanankou", "sanshoku-doukou", "tanyao"]);
    expect(r.limit).toBe("mangan");
  });

  it("toitoi open 2 han 40 fu = 2600", () => {
    const r = ok(score("333s66s77p", "6s", {}, [pon("999m"), pon("222p")]));
    expect(ids(r)).toEqual(["toitoi"]);
    expect(r.fu).toBe(40);
    expect(r.payment.ron).toBe(2600);
  });

  it("sankantsu", () => {
    const r = ok(score("234p5s", "5s", {}, [minkan("2222m"), ankan("3333s"), minkan("4444s")]));
    expect(ids(r)).toContain("sankantsu");
  });

  it("honroutou + toitoi + sanankou", () => {
    const r = ok(score("111m999p111z99s11s", "1s"));
    expect(ids(r)).toEqual(["honroutou", "round-wind", "sanankou", "toitoi"]);
    expect(r.han).toBe(7);
    expect(r.limit).toBe("haneman");
  });

  it("honroutou chiitoitsu 4 han 25 fu = 6400", () => {
    const r = ok(score("11m99m11p99p11s99s1z", "1z"));
    expect(ids(r)).toEqual(["chiitoitsu", "honroutou"]);
    expect(r.payment.ron).toBe(6400);
  });

  it("shousangen", () => {
    const r = ok(score("555z666z77z234m99s", "9s"));
    expect(ids(r)).toEqual(["shousangen", "yakuhai-haku", "yakuhai-hatsu"]);
    expect(r.han).toBe(4);
  });

  it("honitsu closed 3 han 40 fu = 5200", () => {
    const r = ok(score("123m345m777m44z99m", "9m"));
    expect(ids(r)).toEqual(["honitsu"]);
    expect(r.payment.ron).toBe(5200);
  });

  it("honitsu open 2 han 30 fu = 2000", () => {
    const r = ok(score("345m777m99m44z", "9m", {}, [chi("123m")]));
    expect(r.yaku).toEqual([expect.objectContaining({ id: "honitsu", han: 2 })]);
    expect(r.payment.ron).toBe(2000);
  });

  it("chinitsu closed 6 han = haneman", () => {
    const r = ok(score("123p345p678p99p55p", "5p"));
    expect(ids(r)).toContain("chinitsu");
    expect(r.limit).toBe("haneman");
    expect(r.payment.ron).toBe(12000);
  });

  it("chinitsu open is 5 han", () => {
    const r = ok(score("345p678p99p55p", "5p", {}, [chi("123p")]));
    expect(r.yaku).toContainEqual(expect.objectContaining({ id: "chinitsu", han: 5 }));
  });

  it("situational yaku", () => {
    const base = "234m456p55p678s23s";
    expect(ids(ok(score(base, "1s", { tsumo: true, haitei: true })))).toContain("haitei");
    expect(ids(ok(score(base, "1s", { houtei: true })))).toContain("houtei");
    expect(ids(ok(score(base, "1s", { chankan: true })))).toContain("chankan");
    expect(ids(ok(score("234m456p55p23s", "1s", { tsumo: true, rinshan: true }, [ankan("7777s")])))).toContain("rinshan");
    const ipp = ok(score(base, "1s", { riichi: true, ippatsu: true }));
    expect(ids(ipp)).toEqual(["ippatsu", "pinfu", "riichi"]);
    const dr = ok(score(base, "1s", { riichi: true, doubleRiichi: true }));
    expect(dr.yaku).toContainEqual(expect.objectContaining({ id: "double-riichi", han: 2 }));
    expect(ids(dr)).not.toContain("riichi");
  });

  it("riichi allowed with ankan", () => {
    const r = ok(score("234m456p55p23s", "1s", { riichi: true }, [ankan("7777s")]));
    expect(ids(r)).toEqual(["riichi"]); // no pinfu: kan is not a sequence
  });
});

describe("dora", () => {
  it("dora alone is not a yaku", () => {
    expectError(score("456p678s55m67s", "5s", { doraIndicators: ["4m"] }, [chi("234m")], { kuitan: false }), "no-yaku");
  });

  it("counts dora, aka and ura (ura only with riichi)", () => {
    const r = ok(
      score("234m406p55p678s23s", "4s", { riichi: true, doraIndicators: ["1m"], uraDoraIndicators: ["4p"] }),
    );
    expect(r.dora).toEqual({ dora: 1, ura: 3, aka: 1, kita: 0 });
    expect(r.han).toBe(3 + 5);
    expect(r.limit).toBe("baiman");

    const noRiichi = ok(score("234m406p55p678s23s", "4s", { doraIndicators: ["1m"], uraDoraIndicators: ["4p"] }));
    expect(noRiichi.dora).toEqual({ dora: 1, ura: 0, aka: 1, kita: 0 });
  });

  it("aka disabled by rules", () => {
    const r = ok(score("234m406p55p678s23s", "4s", { riichi: true }, [], { akaDora: false }));
    expect(r.dora.aka).toBe(0);
  });

  it("counts dora in kans as 4", () => {
    const r = ok(score("234m456p55p23s", "1s", { riichi: true, doraIndicators: ["6s"] }, [ankan("7777s")]));
    expect(r.dora.dora).toBe(4);
  });

  it("dora are ignored for yakuman", () => {
    const r = ok(score("19m19p19s1234567z", "1m", { doraIndicators: ["9m"] }));
    expect(r.dora).toEqual({ dora: 0, ura: 0, aka: 0, kita: 0 });
  });
});

describe("limits", () => {
  it("4 han 30 fu = 7700 without kiriage, 8000 with", () => {
    // riichi tsumo? use ron: riichi pinfu tanyao + 1 dora
    const o = { riichi: true, doraIndicators: ["1m"] };
    const r = ok(score("234m456p55p678s23s", "4s", o));
    expect(r.han).toBe(4);
    expect(r.fu).toBe(30);
    expect(r.payment.ron).toBe(7700);
    const k = ok(score("234m456p55p678s23s", "4s", o, [], { kiriageMangan: true }));
    expect(k.payment.ron).toBe(8000);
    expect(k.limit).toBe("mangan");
  });

  it("4 han 40 fu is mangan", () => {
    expect(basePointsFor(4, 40, 0, DEFAULT_RULES)).toEqual({ basePoints: 2000, limit: "mangan" });
    expect(basePointsFor(3, 70, 0, DEFAULT_RULES)).toEqual({ basePoints: 2000, limit: "mangan" });
    expect(basePointsFor(3, 60, 0, DEFAULT_RULES)).toEqual({ basePoints: 1920, limit: null });
    expect(basePointsFor(3, 60, 0, { ...DEFAULT_RULES, kiriageMangan: true }).limit).toBe("mangan");
  });

  it("limit table", () => {
    expect(basePointsFor(5, 30, 0, DEFAULT_RULES).limit).toBe("mangan");
    expect(basePointsFor(6, 30, 0, DEFAULT_RULES)).toEqual({ basePoints: 3000, limit: "haneman" });
    expect(basePointsFor(7, 30, 0, DEFAULT_RULES).limit).toBe("haneman");
    expect(basePointsFor(8, 30, 0, DEFAULT_RULES)).toEqual({ basePoints: 4000, limit: "baiman" });
    expect(basePointsFor(10, 30, 0, DEFAULT_RULES).limit).toBe("baiman");
    expect(basePointsFor(11, 30, 0, DEFAULT_RULES)).toEqual({ basePoints: 6000, limit: "sanbaiman" });
    expect(basePointsFor(13, 30, 0, DEFAULT_RULES)).toEqual({ basePoints: 8000, limit: "kazoe-yakuman" });
    expect(basePointsFor(13, 30, 0, { ...DEFAULT_RULES, kazoeYakuman: false })).toEqual({
      basePoints: 6000,
      limit: "sanbaiman",
    });
    expect(basePointsFor(26, 0, 2, DEFAULT_RULES)).toEqual({ basePoints: 16000, limit: "yakuman" });
    expect(basePointsFor(1, 30, 0, DEFAULT_RULES)).toEqual({ basePoints: 240, limit: null });
  });

  it("kazoe yakuman vs sanbaiman", () => {
    const o = { riichi: true, doraIndicators: ["4p", "4p", "4p", "4p"] };
    const r = ok(score("234m456p55p678s23s", "4s", o));
    expect(r.han).toBe(15);
    expect(r.limit).toBe("kazoe-yakuman");
    expect(r.yakumanMultiplier).toBe(0);
    expect(r.payment.ron).toBe(32000);
    const s = ok(score("234m456p55p678s23s", "4s", o, [], { kazoeYakuman: false }));
    expect(s.payment.ron).toBe(24000);
  });

  it("small payments round up to 100", () => {
    // 1 han 30 fu non-dealer tsumo: 300/500; dealer tsumo 500 all; 1 han 40 fu dealer ron 1920 → 2000
    expect(computePayment(240, { tsumo: true, isDealer: false, honba: 0, riichiSticks: 0, playerCount: 4 })).toEqual({
      tsumoDealer: 500,
      tsumoNonDealer: 300,
      total: 1100,
    });
    expect(computePayment(320, { tsumo: false, isDealer: true, honba: 0, riichiSticks: 0, playerCount: 4 }).ron).toBe(2000);
  });
});

describe("yakuman", () => {
  it("kokushi 13-wait is double", () => {
    const r = ok(score("19m19p19s1234567z", "1m"));
    expect(ids(r)).toEqual(["kokushi-13"]);
    expect(r.yakumanMultiplier).toBe(2);
    expect(r.limit).toBe("yakuman");
    expect(r.payment.ron).toBe(64000);
  });

  it("kokushi single wait", () => {
    const r = ok(score("119m19p19s123456z", "7z"));
    expect(ids(r)).toEqual(["kokushi"]);
    expect(r.payment.ron).toBe(32000);
  });

  it("doubleYakuman off caps doubles at 1x", () => {
    const r = ok(score("19m19p19s1234567z", "1m", {}, [], { doubleYakuman: false }));
    expect(r.yakumanMultiplier).toBe(1);
    expect(r.payment.ron).toBe(32000);
  });

  it("suuankou tsumo / ron on shanpon is not suuankou", () => {
    const t = ok(score("111m222p333s44s55z", "5z", { tsumo: true }));
    expect(ids(t)).toEqual(["suuankou"]);
    expect(t.payment).toEqual({ tsumoDealer: 16000, tsumoNonDealer: 8000, total: 32000 });
    const r = ok(score("111m222p333s44s55z", "5z"));
    expect(ids(r)).toEqual(["sanankou", "toitoi", "yakuhai-haku"]);
    expect(r.limit).toBe("mangan");
  });

  it("suuankou tanki is double", () => {
    const r = ok(score("111m222p333s555z4s", "4s"));
    expect(ids(r)).toEqual(["suuankou-tanki"]);
    expect(r.payment.ron).toBe(64000);
  });

  it("suuankou with ankan", () => {
    const r = ok(score("111m222p44s55z", "5z", { tsumo: true }, [ankan("3333s")]));
    expect(ids(r)).toEqual(["suuankou"]);
  });

  it("daisangen", () => {
    const r = ok(score("555z666z77z123m99s", "7z"));
    expect(ids(r)).toEqual(["daisangen"]);
    expect(r.payment.ron).toBe(32000);
  });

  it("daisuushii (double) and shousuushii", () => {
    expect(ok(score("111z222z333z44z55m", "4z")).yakumanMultiplier).toBe(2);
    expect(ids(ok(score("111z222z333z44z55m", "4z")))).toEqual(["daisuushii"]);
    const s = ok(score("111z222z333z44z23m", "1m"));
    expect(ids(s)).toEqual(["shousuushii"]);
  });

  it("tsuuiisou + suuankou tanki stacks to 3x", () => {
    const r = ok(score("111z222z555z666z7z", "7z"));
    expect(ids(r)).toEqual(["suuankou-tanki", "tsuuiisou"]);
    expect(r.yakumanMultiplier).toBe(3);
    expect(r.payment.ron).toBe(96000);
    const single = ok(score("111z222z555z666z7z", "7z", {}, [], { multipleYakuman: false }));
    expect(single.yakumanMultiplier).toBe(2);
    const minimal = ok(score("111z222z555z666z7z", "7z", {}, [], { multipleYakuman: false, doubleYakuman: false }));
    expect(minimal.payment.ron).toBe(32000);
  });

  it("tsuuiisou chiitoitsu", () => {
    const r = ok(score("1122334455667z", "7z"));
    expect(ids(r)).toEqual(["tsuuiisou"]);
  });

  it("ryuuiisou", () => {
    const r = ok(score("223344s666s888s6z", "6z"));
    expect(ids(r)).toEqual(["ryuuiisou"]);
  });

  it("chinroutou", () => {
    const r = ok(score("999m111p999p1s", "1s", {}, [pon("111m")]));
    expect(ids(r)).toEqual(["chinroutou"]);
  });

  it("junsei chuuren (9-wait) is double", () => {
    const r = ok(score("1112345678999m", "5m"));
    expect(ids(r)).toEqual(["junsei-chuuren"]);
    expect(r.payment.ron).toBe(64000);
  });

  it("chuuren single", () => {
    const r = ok(score("1112345567999m", "8m"));
    expect(ids(r)).toEqual(["chuuren"]);
    expect(r.payment.ron).toBe(32000);
  });

  it("suukantsu", () => {
    const r = ok(score("1s", "1s", {}, [minkan("2222m"), ankan("3333p"), minkan("4444s"), ankan("7777z")]));
    expect(ids(r)).toEqual(["suukantsu"]);
  });

  it("tenhou (dealer) and chiihou (non-dealer)", () => {
    const t = ok(score("234m456p55p678s23s", "4s", { tsumo: true, tenhou: true, seatWind: 1 }));
    expect(ids(t)).toEqual(["tenhou"]);
    expect(t.payment).toEqual({ tsumoAll: 16000, total: 48000 });
    const c = ok(score("234m456p55p678s23s", "4s", { tsumo: true, chiihou: true }));
    expect(ids(c)).toEqual(["chiihou"]);
    expect(c.payment.total).toBe(32000);
  });

  it("dealer yakuman ron = 48000", () => {
    expect(ok(score("555z666z77z123m99s", "7z", { seatWind: 1 })).payment.ron).toBe(48000);
  });
});

describe("honba and riichi sticks", () => {
  it("4p ron +300 per honba, sticks to total", () => {
    const r = ok(score("234m456p55p678s23s", "4s", { riichi: true, honba: 2, riichiSticks: 1 }));
    expect(r.payment).toEqual({ ron: 4500, total: 5500 });
  });

  it("4p tsumo +100 per payer per honba", () => {
    const r = ok(score("234m456p55p678s23s", "4s", { riichi: true, tsumo: true, honba: 1, riichiSticks: 2 }));
    expect(r.payment).toEqual({ tsumoDealer: 2700, tsumoNonDealer: 1400, total: 2700 + 2800 + 2000 });
  });
});

describe("3-player", () => {
  const sanma = { playerCount: 3 as const, riichi: true, tsumo: true };
  const h3 = "234p456p678s55s23s";

  it("tsumo loss (ツモ損): payers pay the 4p amounts", () => {
    const r = ok(score(h3, "4s", sanma));
    expect(r.han).toBe(4);
    expect(r.fu).toBe(20);
    expect(r.payment).toEqual({ tsumoDealer: 2600, tsumoNonDealer: 1300, total: 3900 });
    const d = ok(score(h3, "4s", { ...sanma, seatWind: 1 }));
    expect(d.payment).toEqual({ tsumoAll: 2600, total: 5200 });
  });

  it("折半: missing share split between the payers", () => {
    const r = ok(score(h3, "4s", sanma, [], { sanmaTsumoLoss: false }));
    expect(r.payment).toEqual({ tsumoDealer: 3300, tsumoNonDealer: 2000, total: 5300 });
    const d = ok(score(h3, "4s", { ...sanma, seatWind: 1 }, [], { sanmaTsumoLoss: false }));
    expect(d.payment).toEqual({ tsumoAll: 3900, total: 7800 });
  });

  it("honba: ron +1000/stack, tsumo +500 per payer", () => {
    const ron = ok(score(h3, "4s", { playerCount: 3, riichi: true, honba: 2 }));
    expect(ron.payment.ron).toBe(3900 + 2000);
    const t = ok(score(h3, "4s", { ...sanma, honba: 1, riichiSticks: 1 }));
    expect(t.payment).toEqual({ tsumoDealer: 3100, tsumoNonDealer: 1800, total: 3100 + 1800 + 1000 });
  });

  it("kita counts as dora, and as 北 for indicators", () => {
    const r = ok(score(h3, "4s", { ...sanma, kita: 2, doraIndicators: ["3z"] }));
    expect(r.dora).toEqual({ dora: 2, ura: 0, aka: 0, kita: 2 });
    expect(r.han).toBe(8);
  });

  it("1m indicator → 9m dora", () => {
    const r = ok(score("99m456p678s234s55s", "5s", { ...sanma, doraIndicators: ["1m"] }));
    expect(r.dora.dora).toBe(2);
  });

  it("rejects 2m–8m and north seat", () => {
    expectError(score("234m456p55p678s23s", "4s", { playerCount: 3 }), "invalid-tiles");
    expectError(score(h3, "4s", { ...sanma, seatWind: 4 }), "invalid-context");
  });

  it("rinshan allowed after kita without a kan", () => {
    const r = ok(score(h3, "4s", { ...sanma, kita: 1, rinshan: true }));
    expect(ids(r)).toContain("rinshan");
  });
});

describe("validation", () => {
  it("wrong tile count", () => {
    expectError(score("234m456p55p678s2s", "4s"), "wrong-tile-count");
    expectError(score("234m456p55p678s23s", "4s", {}, [chi("678m")]), "wrong-tile-count");
  });

  it("not a winning hand", () => {
    expectError(score("234m456p55p678s29s", "4s"), "not-complete");
  });

  it("too many copies including melds and kita", () => {
    expectError(score("111m456p55p23s", "1m", {}, [chi("123m")]), "too-many-copies");
    expectError(score("44z234p456p678s23s", "4s", { playerCount: 3, kita: 3, riichi: true }), "too-many-copies");
  });

  it("more than one red five per suit", () => {
    expectError(score("234m400p55p678s23s", "4s"), "too-many-red");
  });

  it("invalid tiles and melds", () => {
    expectError(score("234m456p55p678s23s", "8z"), "invalid-tiles");
    expectError(score("456p55p678s23s", "4s", {}, [chi("135m")]), "invalid-meld");
    expectError(score("456p55p678s23s", "4s", {}, [pon("123m")]), "invalid-meld");
    expectError(score("456p55p678s23s", "4s", {}, [{ type: "minkan", tiles: parseTiles("222m") }]), "invalid-meld");
  });

  it("inconsistent context flags", () => {
    const base = "234m456p55p678s23s";
    expectError(score("456p678s55m67s", "5s", { riichi: true }, [chi("234m")]), "invalid-context");
    expectError(score(base, "4s", { ippatsu: true }), "invalid-context");
    expectError(score(base, "4s", { haitei: true }), "invalid-context");
    expectError(score(base, "4s", { tsumo: true, houtei: true }), "invalid-context");
    expectError(score(base, "4s", { tsumo: true, rinshan: true }), "invalid-context");
    expectError(score(base, "4s", { tsumo: true, chankan: true }), "invalid-context");
    expectError(score(base, "4s", { tsumo: true, tenhou: true }), "invalid-context");
    expectError(score(base, "4s", { tsumo: true, chiihou: true, seatWind: 1 }), "invalid-context");
    expectError(score(base, "4s", { kita: 1 }), "invalid-context");
  });
});
