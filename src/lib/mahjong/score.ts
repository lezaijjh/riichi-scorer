/**
 * 算番引擎 — riichi mahjong hand scoring.
 *
 * Conventions (documented choices where rule sets differ):
 *
 * - Payments: B = basic points, ceil100(x) = Math.ceil(x / 100) * 100.
 *   4-player: ron dealer ceil100(6B), non-dealer ceil100(4B); dealer tsumo: each pays ceil100(2B);
 *   non-dealer tsumo: dealer ceil100(2B), each other non-dealer ceil100(B).
 * - 3-player tsumo:
 *   - rules.sanmaTsumoLoss = true (ツモ損): each payer pays the 4-player amount; the absent player's
 *     share is lost.
 *   - rules.sanmaTsumoLoss = false (折半): the absent player's share S (2B for a dealer tsumo, B for a
 *     non-dealer tsumo, since the absent seat is a non-dealer) is split: each payer adds ceil100(S / 2).
 * - Honba (本場), Mahjong Soul (雀魂) convention:
 *   4-player: ron +300×n, tsumo +100×n per payer.
 *   3-player: ron +1000×n, tsumo +500×n per payer (two payers).
 * - Riichi sticks on the table: +1000 each to the winner's total.
 * - Fu: open hand with no fu won by ron → 30 fu (喰い平和形). Pinfu tsumo → 20 fu (pinfu and tsumo both
 *   count). Chiitoitsu → fixed 25 fu. Double-wind pair → 4 fu.
 * - Yakuman: normal yaku and dora are ignored. Double yakuman (国士13面, 四暗刻単騎, 純正九蓮, 大四喜) only
 *   with rules.doubleYakuman; stacking only with rules.multipleYakuman (otherwise the single largest).
 *   Kazoe (13+ han without yakuman) scores as yakuman with rules.kazoeYakuman, else sanbaiman; kazoe
 *   reports yakumanMultiplier 0 and limit "kazoe-yakuman".
 * - Red fives: at most one per suit. Rinshan is accepted without a kan in 3-player when kita > 0 (北抜き
 *   replacement draw).
 */
import {
  doraIndexFromIndicator,
  indexToTile,
  isDragonIndex,
  isHonorIndex,
  isTerminalIndex,
  isTerminalOrHonorIndex,
  isWindIndex,
  parseTile,
  sortTiles,
  tileIndex,
  tileLabel,
} from "./tiles";
import {
  DEFAULT_RULES,
  type FuItem,
  type HandInput,
  type LimitName,
  type Meld,
  type Payment,
  type Rules,
  type ScoreError,
  type ScoreOutcome,
  type ScoreResult,
  type Tile,
  type WaitType,
  type WinContext,
  type YakuResult,
  type DecompositionGroup,
} from "./types";

// ---------------------------------------------------------------------------
// Points
// ---------------------------------------------------------------------------

export const ceil100 = (x: number) => Math.ceil(x / 100) * 100;

/** 基本点 and limit name from han/fu. yakumanMultiplier > 0 means a (counted) yakuman hand. */
export function basePointsFor(
  han: number,
  fu: number,
  yakumanMultiplier: number,
  rules: Rules = DEFAULT_RULES,
): { basePoints: number; limit: LimitName } {
  if (yakumanMultiplier > 0) return { basePoints: 8000 * yakumanMultiplier, limit: "yakuman" };
  if (han >= 13) {
    return rules.kazoeYakuman
      ? { basePoints: 8000, limit: "kazoe-yakuman" }
      : { basePoints: 6000, limit: "sanbaiman" };
  }
  if (han >= 11) return { basePoints: 6000, limit: "sanbaiman" };
  if (han >= 8) return { basePoints: 4000, limit: "baiman" };
  if (han >= 6) return { basePoints: 3000, limit: "haneman" };
  if (han >= 5) return { basePoints: 2000, limit: "mangan" };
  const base = fu * 2 ** (han + 2);
  if (base >= 2000) return { basePoints: 2000, limit: "mangan" };
  if (rules.kiriageMangan && base === 1920) return { basePoints: 2000, limit: "mangan" };
  return { basePoints: base, limit: null };
}

export interface PaymentContext {
  tsumo: boolean;
  isDealer: boolean;
  honba: number;
  riichiSticks: number;
  playerCount: 3 | 4;
}

export function computePayment(basePoints: number, pc: PaymentContext, rules: Rules = DEFAULT_RULES): Payment {
  const B = basePoints;
  const sticks = pc.riichiSticks * 1000;
  const sanma = pc.playerCount === 3;
  if (!pc.tsumo) {
    const ron = ceil100(B * (pc.isDealer ? 6 : 4)) + (sanma ? 1000 : 300) * pc.honba;
    return { ron, total: ron + sticks };
  }
  const h = (sanma ? 500 : 100) * pc.honba;
  const split = sanma && !rules.sanmaTsumoLoss;
  if (pc.isDealer) {
    const each = ceil100(2 * B) + (split ? ceil100(B) : 0) + h;
    return { tsumoAll: each, total: each * (sanma ? 2 : 3) + sticks };
  }
  const dealer = ceil100(2 * B) + (split ? ceil100(B / 2) : 0) + h;
  const nonDealer = ceil100(B) + (split ? ceil100(B / 2) : 0) + h;
  return {
    tsumoDealer: dealer,
    tsumoNonDealer: nonDealer,
    total: dealer + nonDealer * (sanma ? 1 : 2) + sticks,
  };
}

// ---------------------------------------------------------------------------
// Yaku catalogue
// ---------------------------------------------------------------------------

const Y = {
  riichi: "立直",
  "double-riichi": "ダブル立直",
  ippatsu: "一発",
  "menzen-tsumo": "門前清自摸和",
  pinfu: "平和",
  iipeikou: "一盃口",
  ryanpeikou: "二盃口",
  tanyao: "断幺九",
  "yakuhai-haku": "役牌 白",
  "yakuhai-hatsu": "役牌 發",
  "yakuhai-chun": "役牌 中",
  "seat-wind": "自風牌",
  "round-wind": "場風牌",
  haitei: "海底摸月",
  houtei: "河底撈魚",
  rinshan: "嶺上開花",
  chankan: "搶槓",
  chanta: "混全帯幺九",
  junchan: "純全帯幺九",
  ittsu: "一気通貫",
  sanshoku: "三色同順",
  "sanshoku-doukou": "三色同刻",
  toitoi: "対々和",
  sanankou: "三暗刻",
  sankantsu: "三槓子",
  honroutou: "混老頭",
  shousangen: "小三元",
  honitsu: "混一色",
  chinitsu: "清一色",
  chiitoitsu: "七対子",
  kokushi: "国士無双",
  "kokushi-13": "国士無双十三面待ち",
  suuankou: "四暗刻",
  "suuankou-tanki": "四暗刻単騎",
  daisangen: "大三元",
  shousuushii: "小四喜",
  daisuushii: "大四喜",
  tsuuiisou: "字一色",
  ryuuiisou: "緑一色",
  chinroutou: "清老頭",
  chuuren: "九蓮宝燈",
  "junsei-chuuren": "純正九蓮宝燈",
  suukantsu: "四槓子",
  tenhou: "天和",
  chiihou: "地和",
} as const;

type YakuId = keyof typeof Y;

const WIND_KANJI = ["東", "南", "西", "北"];

function yaku(id: YakuId, han: number, suffix = ""): YakuResult {
  return { id, name: Y[id] + suffix, han };
}

/** Yakuman entry; `mult` = 1 or 2. */
function ykm(id: YakuId, mult: number): YakuResult {
  return { id, name: Y[id], han: 13 * mult, yakuman: true };
}

// ---------------------------------------------------------------------------
// Internal hand model
// ---------------------------------------------------------------------------

type GroupKind = "seq" | "trip" | "kan" | "pair";

interface Group {
  kind: GroupKind;
  /** Tile index; for sequences the lowest tile. */
  idx: number;
  /** Open for fu/ankou purposes (called meld, or a triplet completed by ron). */
  open: boolean;
  /** Called meld (chi/pon/minkan/ankan) rather than a concealed group. */
  meld?: Meld;
}

interface Parsed {
  closedTiles: Tile[];
  closedCounts: number[];
  winIdx: number;
  meldGroups: Group[];
  /** Every physical tile (concealed + win + meld tiles, kans as 4). */
  allTiles: Tile[];
  /** 34-counts of shapes (kans counted as 3 so decomposition math is uniform). */
  shapeCounts: number[];
  menzen: boolean;
}

interface Candidate {
  groups: Group[];
  /** Index into groups of the group completed by the win tile (-1 for kokushi). */
  winGroup: number;
  wait: WaitType;
  form: "standard" | "chiitoitsu" | "kokushi";
}

interface Evaluated {
  cand: Candidate;
  yaku: YakuResult[];
  yakumanMultiplier: number;
  han: number;
  fu: number;
  fuBreakdown: FuItem[];
  basePoints: number;
  limit: LimitName;
  dora: ScoreResult["dora"];
}

const err = (code: string, message: string): ScoreError => ({ ok: false, code, message });

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

function isNonNegInt(n: unknown): n is number {
  return typeof n === "number" && Number.isInteger(n) && n >= 0;
}

function validateContext(ctx: WinContext, hasKan: boolean, menzen: boolean, hasMelds: boolean): ScoreError | null {
  const dealer = ctx.seatWind === 1;
  if (ctx.playerCount !== 3 && ctx.playerCount !== 4) return err("invalid-context", "人数必须是 3 或 4");
  if (![1, 2, 3, 4].includes(ctx.roundWind)) return err("invalid-context", "场风无效");
  if (![1, 2, 3, 4].includes(ctx.seatWind)) return err("invalid-context", "自风无效");
  if (ctx.playerCount === 3 && ctx.seatWind === 4) return err("invalid-context", "三人麻将没有北家");
  if (!isNonNegInt(ctx.honba)) return err("invalid-context", "本场数必须是非负整数");
  if (!isNonNegInt(ctx.riichiSticks)) return err("invalid-context", "供托数必须是非负整数");
  if (!isNonNegInt(ctx.kita)) return err("invalid-context", "拔北数必须是非负整数");
  if (ctx.playerCount === 4 && ctx.kita > 0) return err("invalid-context", "四人麻将没有拔北");
  const riichi = ctx.riichi || ctx.doubleRiichi;
  if (riichi && !menzen) return err("invalid-context", "副露后不能立直");
  if (ctx.ippatsu && !riichi) return err("invalid-context", "一发必须先立直");
  if (ctx.haitei && !ctx.tsumo) return err("invalid-context", "海底摸月必须是自摸");
  if (ctx.houtei && ctx.tsumo) return err("invalid-context", "河底捞鱼必须是荣和");
  if (ctx.rinshan && !ctx.tsumo) return err("invalid-context", "岭上开花必须是自摸");
  if (ctx.chankan && ctx.tsumo) return err("invalid-context", "抢杠必须是荣和");
  if (ctx.haitei && ctx.rinshan) return err("invalid-context", "海底摸月与岭上开花不能同时成立");
  if (ctx.houtei && ctx.chankan) return err("invalid-context", "河底捞鱼与抢杠不能同时成立");
  if (ctx.rinshan && !hasKan && ctx.kita === 0) return err("invalid-context", "岭上开花需要先开杠（或拔北）");
  if (ctx.rinshan && ctx.ippatsu && ctx.kita === 0) return err("invalid-context", "开杠后一发已消失");
  if (ctx.tenhou && ctx.chiihou) return err("invalid-context", "天和与地和不能同时成立");
  if (ctx.tenhou && (!dealer || !ctx.tsumo || hasMelds)) return err("invalid-context", "天和须为庄家第一巡自摸且无副露");
  if (ctx.chiihou && (dealer || !ctx.tsumo || hasMelds)) return err("invalid-context", "地和须为闲家第一巡自摸且无副露");
  return null;
}

function parseHand(hand: HandInput, ctx: WinContext): Parsed | ScoreError {
  if (!hand || !Array.isArray(hand.concealed) || !Array.isArray(hand.melds)) {
    return err("invalid-tiles", "手牌数据格式错误");
  }
  const bad = [...hand.concealed, hand.winTile].find((t) => !parseTile(t));
  if (bad !== undefined) return err("invalid-tiles", `无效的牌：${String(bad)}`);

  const meldGroups: Group[] = [];
  const allTiles: Tile[] = [...hand.concealed, hand.winTile];
  for (const meld of hand.melds) {
    const tiles = meld?.tiles ?? [];
    if (tiles.some((t) => !parseTile(t))) return err("invalid-meld", "副露中有无效的牌");
    const idxs = tiles.map(tileIndex).sort((a, b) => a - b);
    const same = idxs.every((i) => i === idxs[0]);
    switch (meld.type) {
      case "chi":
        if (
          idxs.length !== 3 ||
          isHonorIndex(idxs[0]) ||
          idxs[1] !== idxs[0] + 1 ||
          idxs[2] !== idxs[0] + 2 ||
          Math.floor(idxs[0] / 9) !== Math.floor(idxs[2] / 9)
        ) {
          return err("invalid-meld", "吃的三张牌必须是同花色顺子");
        }
        meldGroups.push({ kind: "seq", idx: idxs[0], open: true, meld });
        break;
      case "pon":
        if (idxs.length !== 3 || !same) return err("invalid-meld", "碰必须是三张相同的牌");
        meldGroups.push({ kind: "trip", idx: idxs[0], open: true, meld });
        break;
      case "minkan":
      case "ankan":
        if (idxs.length !== 4 || !same) return err("invalid-meld", "杠必须是四张相同的牌");
        meldGroups.push({ kind: "kan", idx: idxs[0], open: meld.type === "minkan", meld });
        break;
      default:
        return err("invalid-meld", "未知的副露类型");
    }
    allTiles.push(...tiles);
  }

  const expected = 14 - 3 * hand.melds.length;
  const closedTiles = [...hand.concealed, hand.winTile];
  if (closedTiles.length !== expected || hand.melds.length > 4) {
    return err(
      "wrong-tile-count",
      `手牌张数不正确：有 ${hand.melds.length} 组副露时，门内应为 ${expected - 1} 张 + 和了牌，实际为 ${hand.concealed.length} 张 + 和了牌`,
    );
  }

  const physical = new Array<number>(34).fill(0);
  for (const t of allTiles) physical[tileIndex(t)]++;
  physical[30] += ctx.kita ?? 0;
  for (let i = 0; i < 34; i++) {
    if (physical[i] > 4) {
      const extra = i === 30 && ctx.kita ? "（含拔北）" : "";
      return err("too-many-copies", `${tileLabel(indexToTile(i))} 超过 4 张${extra}`);
    }
  }
  for (const suit of ["m", "p", "s"]) {
    if (allTiles.filter((t) => t === `0${suit}`).length > 1) {
      return err("too-many-red", `赤${tileLabel(`5${suit}`).slice(1)}最多只能有 1 张`);
    }
  }
  if (ctx.playerCount === 3) {
    const banned = [...allTiles, ...(ctx.doraIndicators ?? []), ...(ctx.uraDoraIndicators ?? [])].find((t) => {
      const p = parseTile(t);
      return p && p.suit === "m" && p.num >= 2 && p.num <= 8;
    });
    if (banned) return err("invalid-tiles", `三人麻将没有 ${tileLabel(banned)}`);
  }
  for (const t of [...(ctx.doraIndicators ?? []), ...(ctx.uraDoraIndicators ?? [])]) {
    if (!parseTile(t)) return err("invalid-tiles", `无效的宝牌指示牌：${String(t)}`);
  }

  const closedCounts = new Array<number>(34).fill(0);
  for (const t of closedTiles) closedCounts[tileIndex(t)]++;
  const shapeCounts = [...closedCounts];
  for (const g of meldGroups) {
    if (g.kind === "seq") for (let k = 0; k < 3; k++) shapeCounts[g.idx + k]++;
    else shapeCounts[g.idx] += 3;
  }

  return {
    closedTiles,
    closedCounts,
    winIdx: tileIndex(hand.winTile),
    meldGroups,
    allTiles,
    shapeCounts,
    menzen: meldGroups.every((g) => g.meld?.type === "ankan"),
  };
}

// ---------------------------------------------------------------------------
// Decomposition
// ---------------------------------------------------------------------------

function decomposeSets(c: number[], acc: Group[], out: Group[][]) {
  let i = 0;
  while (i < 34 && c[i] === 0) i++;
  if (i === 34) {
    out.push([...acc]);
    return;
  }
  if (c[i] >= 3) {
    c[i] -= 3;
    acc.push({ kind: "trip", idx: i, open: false });
    decomposeSets(c, acc, out);
    acc.pop();
    c[i] += 3;
  }
  if (i < 27 && i % 9 <= 6 && c[i + 1] > 0 && c[i + 2] > 0) {
    c[i]--;
    c[i + 1]--;
    c[i + 2]--;
    acc.push({ kind: "seq", idx: i, open: false });
    decomposeSets(c, acc, out);
    acc.pop();
    c[i]++;
    c[i + 1]++;
    c[i + 2]++;
  }
}

/** All standard (sets + pair) decompositions of the concealed part. */
function decomposeStandard(counts: number[]): Group[][] {
  const out: Group[][] = [];
  const c = [...counts];
  for (let p = 0; p < 34; p++) {
    if (c[p] < 2) continue;
    c[p] -= 2;
    const sets: Group[][] = [];
    decomposeSets(c, [], sets);
    for (const s of sets) out.push([{ kind: "pair", idx: p, open: false }, ...s]);
    c[p] += 2;
  }
  return out;
}

function seqWait(start: number, win: number): WaitType {
  const pos = win - start;
  if (pos === 1) return "kanchan";
  if (pos === 0 && start % 9 === 6) return "penchan";
  if (pos === 2 && start % 9 === 0) return "penchan";
  return "ryanmen";
}

const KOKUSHI = [0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33];

function candidates(p: Parsed): Candidate[] {
  const out: Candidate[] = [];
  const w = p.winIdx;
  for (const closed of decomposeStandard(p.closedCounts)) {
    const seen = new Set<string>();
    closed.forEach((g, gi) => {
      let wait: WaitType | null = null;
      if (g.kind === "pair" && g.idx === w) wait = "tanki";
      else if (g.kind === "trip" && g.idx === w) wait = "shanpon";
      else if (g.kind === "seq" && w >= g.idx && w <= g.idx + 2) wait = seqWait(g.idx, w);
      if (!wait) return;
      const key = `${g.kind}${g.idx}${wait}`;
      if (seen.has(key)) return;
      seen.add(key);
      out.push({ groups: [...closed, ...p.meldGroups], winGroup: gi, wait, form: "standard" });
    });
  }
  if (p.meldGroups.length === 0) {
    const c = p.closedCounts;
    const pairs = c.filter((n) => n === 2).length;
    if (pairs === 7) {
      const groups: Group[] = [];
      c.forEach((n, i) => n === 2 && groups.push({ kind: "pair", idx: i, open: false }));
      out.push({ groups, winGroup: groups.findIndex((g) => g.idx === w), wait: "tanki", form: "chiitoitsu" });
    }
    if (KOKUSHI.every((i) => c[i] >= 1) && KOKUSHI.reduce((s, i) => s + c[i], 0) === 14) {
      const thirteen = c[w] === 2;
      out.push({ groups: [], winGroup: -1, wait: thirteen ? "kokushi-13" : "kokushi", form: "kokushi" });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Yaku / fu evaluation
// ---------------------------------------------------------------------------

function groupTiles(g: Group): number[] {
  if (g.kind === "seq") return [g.idx, g.idx + 1, g.idx + 2];
  if (g.kind === "pair") return [g.idx, g.idx];
  if (g.kind === "kan") return [g.idx, g.idx, g.idx, g.idx];
  return [g.idx, g.idx, g.idx];
}

const isSet3 = (g: Group) => g.kind === "trip" || g.kind === "kan";
const hasTermOrHonor = (g: Group) =>
  g.kind === "seq" ? g.idx % 9 === 0 || g.idx % 9 === 6 : isTerminalOrHonorIndex(g.idx);

interface YakuEval {
  yaku: YakuResult[];
  yakuman: YakuResult[];
}

function windIdx(w: number) {
  return 26 + w;
}

function evaluateYaku(cand: Candidate, p: Parsed, ctx: WinContext, rules: Rules): YakuEval {
  const yakuList: YakuResult[] = [];
  const yakuman: YakuResult[] = [];
  const menzen = p.menzen;
  const counts = p.shapeCounts;
  const used = counts.map((n, i) => (n > 0 ? i : -1)).filter((i) => i >= 0);
  const seat = windIdx(ctx.seatWind);
  const round = windIdx(ctx.roundWind);
  const riichi = ctx.riichi || ctx.doubleRiichi;

  // Hand-shape-independent yakuman.
  if (ctx.tenhou) yakuman.push(ykm("tenhou", 1));
  if (ctx.chiihou) yakuman.push(ykm("chiihou", 1));
  if (used.every(isHonorIndex)) yakuman.push(ykm("tsuuiisou", 1));
  if (used.every((i) => [19, 20, 21, 23, 25, 32].includes(i))) yakuman.push(ykm("ryuuiisou", 1));
  if (used.every(isTerminalIndex)) yakuman.push(ykm("chinroutou", 1));

  if (cand.form === "kokushi") {
    yakuman.push(cand.wait === "kokushi-13" ? ykm("kokushi-13", 2) : ykm("kokushi", 1));
    return { yaku: [], yakuman };
  }

  // Shared simple yaku.
  if (ctx.doubleRiichi) yakuList.push(yaku("double-riichi", 2));
  else if (ctx.riichi) yakuList.push(yaku("riichi", 1));
  if (ctx.ippatsu && riichi) yakuList.push(yaku("ippatsu", 1));
  if (ctx.tsumo && menzen) yakuList.push(yaku("menzen-tsumo", 1));
  if (ctx.haitei) yakuList.push(yaku("haitei", 1));
  if (ctx.houtei) yakuList.push(yaku("houtei", 1));
  if (ctx.rinshan) yakuList.push(yaku("rinshan", 1));
  if (ctx.chankan) yakuList.push(yaku("chankan", 1));
  if (used.every((i) => !isTerminalOrHonorIndex(i)) && (menzen || rules.kuitan)) {
    yakuList.push(yaku("tanyao", 1));
  }
  const suits = new Set(used.filter((i) => i < 27).map((i) => Math.floor(i / 9)));
  const hasHonor = used.some(isHonorIndex);
  if (suits.size === 1 && !hasHonor) yakuList.push(yaku("chinitsu", menzen ? 6 : 5));
  else if (suits.size === 1 && hasHonor) yakuList.push(yaku("honitsu", menzen ? 3 : 2));
  if (used.every(isTerminalOrHonorIndex) && hasHonor && suits.size > 0) yakuList.push(yaku("honroutou", 2));

  if (cand.form === "chiitoitsu") {
    yakuList.push(yaku("chiitoitsu", 2));
    return { yaku: yakuList, yakuman };
  }

  // Standard form.
  const groups = cand.groups;
  const pair = groups.find((g) => g.kind === "pair")!;
  const sets = groups.filter((g) => g.kind !== "pair");
  const seqs = sets.filter((g) => g.kind === "seq");
  const trips = sets.filter(isSet3);
  const concealedTrips = trips.filter((g) => !g.open);
  const kans = sets.filter((g) => g.kind === "kan");
  const isYakuhai = (i: number) => isDragonIndex(i) || i === seat || i === round;

  // Yakuman.
  if (concealedTrips.length === 4) {
    yakuman.push(cand.wait === "tanki" ? ykm("suuankou-tanki", 2) : ykm("suuankou", 1));
  }
  const dragonTrips = trips.filter((g) => isDragonIndex(g.idx)).length;
  if (dragonTrips === 3) yakuman.push(ykm("daisangen", 1));
  const windTrips = trips.filter((g) => isWindIndex(g.idx)).length;
  if (windTrips === 4) yakuman.push(ykm("daisuushii", 2));
  else if (windTrips === 3 && isWindIndex(pair.idx)) yakuman.push(ykm("shousuushii", 1));
  if (kans.length === 4) yakuman.push(ykm("suukantsu", 1));
  if (p.meldGroups.length === 0 && suits.size === 1 && !hasHonor) {
    const base = [...suits][0] * 9;
    const c = counts.slice(base, base + 9);
    if (c[0] >= 3 && c[8] >= 3 && c.every((n) => n >= 1)) {
      const before = [...c];
      before[p.winIdx - base]--;
      const junsei = [3, 1, 1, 1, 1, 1, 1, 1, 3].every((n, k) => before[k] === n);
      yakuman.push(junsei ? ykm("junsei-chuuren", 2) : ykm("chuuren", 1));
    }
  }

  // Normal yaku.
  const pinfu =
    menzen && seqs.length === 4 && cand.wait === "ryanmen" && !isYakuhai(pair.idx);
  if (pinfu) yakuList.push(yaku("pinfu", 1));

  if (menzen) {
    const byIdx = new Map<number, number>();
    for (const s of seqs) byIdx.set(s.idx, (byIdx.get(s.idx) ?? 0) + 1);
    const dup = [...byIdx.values()].reduce((s, n) => s + Math.floor(n / 2), 0);
    if (dup >= 2) yakuList.push(yaku("ryanpeikou", 3));
    else if (dup === 1) yakuList.push(yaku("iipeikou", 1));
  }

  for (const t of trips) {
    if (t.idx === 31) yakuList.push(yaku("yakuhai-haku", 1));
    if (t.idx === 32) yakuList.push(yaku("yakuhai-hatsu", 1));
    if (t.idx === 33) yakuList.push(yaku("yakuhai-chun", 1));
    if (t.idx === seat) yakuList.push(yaku("seat-wind", 1, ` ${WIND_KANJI[ctx.seatWind - 1]}`));
    if (t.idx === round) yakuList.push(yaku("round-wind", 1, ` ${WIND_KANJI[ctx.roundWind - 1]}`));
  }

  if (seqs.length > 0 && groups.every(hasTermOrHonor)) {
    if (hasHonor) yakuList.push(yaku("chanta", menzen ? 2 : 1));
    else yakuList.push(yaku("junchan", menzen ? 3 : 2));
  }

  const seqSet = new Set(seqs.map((s) => s.idx));
  for (let s = 0; s < 3; s++) {
    if (seqSet.has(s * 9) && seqSet.has(s * 9 + 3) && seqSet.has(s * 9 + 6)) {
      yakuList.push(yaku("ittsu", menzen ? 2 : 1));
      break;
    }
  }
  for (let n = 0; n < 7; n++) {
    if (seqSet.has(n) && seqSet.has(n + 9) && seqSet.has(n + 18)) {
      yakuList.push(yaku("sanshoku", menzen ? 2 : 1));
      break;
    }
  }
  const tripSet = new Set(trips.map((t) => t.idx));
  for (let n = 0; n < 9; n++) {
    if (tripSet.has(n) && tripSet.has(n + 9) && tripSet.has(n + 18)) {
      yakuList.push(yaku("sanshoku-doukou", 2));
      break;
    }
  }
  if (trips.length === 4) yakuList.push(yaku("toitoi", 2));
  if (concealedTrips.length === 3) yakuList.push(yaku("sanankou", 2));
  if (kans.length === 3) yakuList.push(yaku("sankantsu", 2));
  if (dragonTrips === 2 && isDragonIndex(pair.idx)) yakuList.push(yaku("shousangen", 2));

  return { yaku: yakuList, yakuman };
}

function setFuLabel(g: Group): string {
  const kind = g.kind === "kan" ? (g.open ? "明杠" : "暗杠") : g.open ? "明刻" : "暗刻";
  const tier = isTerminalOrHonorIndex(g.idx) ? "幺九" : "中张";
  return `${kind}（${tier}）${tileLabel(indexToTile(g.idx))}`;
}

function computeFu(cand: Candidate, p: Parsed, ctx: WinContext, pinfu: boolean): { fu: number; items: FuItem[] } {
  if (cand.form === "chiitoitsu") return { fu: 25, items: [{ label: "七对子", fu: 25 }] };
  const items: FuItem[] = [{ label: "副底", fu: 20 }];
  if (p.menzen && !ctx.tsumo) items.push({ label: "门前荣和", fu: 10 });
  if (cand.form === "kokushi") {
    if (ctx.tsumo) items.push({ label: "自摸", fu: 2 });
    return finishFu(items);
  }
  if (pinfu) return finishFu(items);
  if (ctx.tsumo) items.push({ label: "自摸", fu: 2 });

  const seat = windIdx(ctx.seatWind);
  const round = windIdx(ctx.roundWind);
  for (const g of cand.groups) {
    if (!isSet3(g)) continue;
    let fu = 2;
    if (!g.open) fu *= 2;
    if (isTerminalOrHonorIndex(g.idx)) fu *= 2;
    if (g.kind === "kan") fu *= 4;
    items.push({ label: setFuLabel(g), fu });
  }
  const pair = cand.groups.find((g) => g.kind === "pair")!;
  const pairName = tileLabel(indexToTile(pair.idx));
  if (isDragonIndex(pair.idx)) items.push({ label: `役牌雀头 ${pairName}`, fu: 2 });
  if (pair.idx === seat && pair.idx === round) items.push({ label: `连风雀头 ${pairName}`, fu: 4 });
  else if (pair.idx === seat) items.push({ label: `自风雀头 ${pairName}`, fu: 2 });
  else if (pair.idx === round) items.push({ label: `场风雀头 ${pairName}`, fu: 2 });
  if (cand.wait === "kanchan") items.push({ label: "嵌张听牌", fu: 2 });
  if (cand.wait === "penchan") items.push({ label: "边张听牌", fu: 2 });
  if (cand.wait === "tanki") items.push({ label: "单骑听牌", fu: 2 });

  if (!p.menzen && items.length === 1) items.push({ label: "副露平和形荣和", fu: 10 });
  return finishFu(items);
}

function finishFu(items: FuItem[]) {
  const raw = items.reduce((s, i) => s + i.fu, 0);
  return { fu: Math.ceil(raw / 10) * 10, items };
}

function countDora(p: Parsed, ctx: WinContext, rules: Rules): ScoreResult["dora"] {
  const shape = new Array<number>(34).fill(0);
  for (const t of p.allTiles) shape[tileIndex(t)]++;
  shape[30] += ctx.kita;
  const count = (indicators: Tile[]) =>
    indicators.reduce((s, ind) => s + shape[doraIndexFromIndicator(ind, ctx.playerCount)], 0);
  const riichi = ctx.riichi || ctx.doubleRiichi;
  return {
    dora: count(ctx.doraIndicators ?? []),
    ura: riichi ? count(ctx.uraDoraIndicators ?? []) : 0,
    aka: rules.akaDora ? p.allTiles.filter((t) => t[0] === "0").length : 0,
    kita: ctx.playerCount === 3 ? ctx.kita : 0,
  };
}

function evaluate(cand: Candidate, p: Parsed, ctx: WinContext, rules: Rules): Evaluated | null {
  // A triplet completed by ron counts as open (明刻) for fu and 暗刻 yaku.
  if (cand.form === "standard" && cand.wait === "shanpon" && !ctx.tsumo) {
    cand = {
      ...cand,
      groups: cand.groups.map((g, i) => (i === cand.winGroup ? { ...g, open: true } : g)),
    };
  }
  const { yaku: normal, yakuman: rawYakuman } = evaluateYaku(cand, p, ctx, rules);
  const pinfu = normal.some((y) => y.id === "pinfu");
  const { fu, items } = computeFu(cand, p, ctx, pinfu);

  if (rawYakuman.length > 0) {
    let list = rawYakuman.map((y) =>
      !rules.doubleYakuman && y.han > 13 ? { ...y, han: 13 } : y,
    );
    if (!rules.multipleYakuman) {
      list = [list.reduce((best, y) => (y.han > best.han ? y : best))];
    }
    const mult = list.reduce((s, y) => s + y.han / 13, 0);
    const { basePoints, limit } = basePointsFor(13 * mult, fu, mult, rules);
    return {
      cand,
      yaku: list,
      yakumanMultiplier: mult,
      han: 13 * mult,
      fu,
      fuBreakdown: items,
      basePoints,
      limit,
      dora: { dora: 0, ura: 0, aka: 0, kita: 0 },
    };
  }
  if (normal.length === 0) return null;
  const dora = countDora(p, ctx, rules);
  const han = normal.reduce((s, y) => s + y.han, 0) + dora.dora + dora.ura + dora.aka + dora.kita;
  const { basePoints, limit } = basePointsFor(han, fu, 0, rules);
  return { cand, yaku: normal, yakumanMultiplier: 0, han, fu, fuBreakdown: items, basePoints, limit, dora };
}

function better(a: Evaluated, b: Evaluated): boolean {
  if (a.basePoints !== b.basePoints) return a.basePoints > b.basePoints;
  if (a.han !== b.han) return a.han > b.han;
  return a.fu > b.fu;
}

// ---------------------------------------------------------------------------
// Output formatting
// ---------------------------------------------------------------------------

function buildGroups(e: Evaluated, p: Parsed): DecompositionGroup[] {
  const cand = e.cand;
  if (cand.form === "kokushi") {
    return [{ kind: "kokushi", tiles: sortTiles(p.closedTiles), open: false, containsWinTile: true }];
  }
  const reds: Record<string, number> = { m: 0, p: 0, s: 0 };
  for (const t of p.closedTiles) if (t[0] === "0") reds[t[1]]++;
  const out: DecompositionGroup[] = [];
  const closed = cand.groups
    .map((g, i) => ({ g, i }))
    .filter(({ g }) => !g.meld)
    .sort((a, b) => a.g.idx - b.g.idx || (a.g.kind === "pair" ? 1 : 0) - (b.g.kind === "pair" ? 1 : 0));
  for (const { g, i } of closed) {
    const tiles = groupTiles(g).map((idx) => {
      const t = indexToTile(idx);
      if (t[0] === "5" && t[1] !== "z" && reds[t[1]] > 0) {
        reds[t[1]]--;
        return `0${t[1]}`;
      }
      return t;
    });
    out.push({
      kind: g.kind === "seq" ? "sequence" : g.kind === "trip" ? "triplet" : "pair",
      tiles: sortTiles(tiles),
      open: false,
      containsWinTile: i === cand.winGroup,
    });
  }
  for (const g of cand.groups) {
    if (!g.meld) continue;
    out.push({ kind: g.meld.type, tiles: sortTiles(g.meld.tiles), open: g.meld.type !== "ankan", containsWinTile: false });
  }
  return out;
}

function groupString(g: DecompositionGroup): string {
  const suit = g.tiles[0][1];
  const sameSuit = g.tiles.every((t) => t[1] === suit);
  return sameSuit ? g.tiles.map((t) => t[0]).join("") + suit : g.tiles.join("");
}

// ---------------------------------------------------------------------------
// Public entry point
// ---------------------------------------------------------------------------

export function calculateScore(hand: HandInput, ctx: WinContext, rules: Rules = DEFAULT_RULES): ScoreOutcome {
  const parsed = parseHand(hand, ctx);
  if ("ok" in parsed) return parsed;
  const hasKan = parsed.meldGroups.some((g) => g.kind === "kan");
  const ctxErr = validateContext(ctx, hasKan, parsed.menzen, parsed.meldGroups.length > 0);
  if (ctxErr) return ctxErr;

  const cands = candidates(parsed);
  if (cands.length === 0) return err("not-complete", "手牌未和了：无法组成 4 面子 1 雀头、七对子或国士无双");

  let best: Evaluated | null = null;
  for (const c of cands) {
    const e = evaluate(c, parsed, ctx, rules);
    if (e && (!best || better(e, best))) best = e;
  }
  if (!best) return err("no-yaku", "无役：宝牌不算役，至少需要一个役才能和了");

  const isDealer = ctx.seatWind === 1;
  const payment = computePayment(
    best.basePoints,
    { tsumo: ctx.tsumo, isDealer, honba: ctx.honba, riichiSticks: ctx.riichiSticks, playerCount: ctx.playerCount },
    rules,
  );
  const groups = buildGroups(best, parsed);
  return {
    ok: true,
    han: best.han,
    fu: best.fu,
    fuBreakdown: best.fuBreakdown,
    yaku: best.yaku,
    dora: best.dora,
    yakumanMultiplier: best.yakumanMultiplier,
    limit: best.limit,
    basePoints: best.basePoints,
    isDealer,
    payment,
    decomposition: groups.map(groupString),
    wait: best.cand.wait,
    groups,
  };
}
