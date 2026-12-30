/**
 * Tile notation: "<n><suit>".
 *   m = 萬子, p = 筒子, s = 索子 with n = 1..9, and n = 0 for the red five (赤五).
 *   z = 字牌 with 1..7 = 東 南 西 北 白 發 中.
 */
export type Tile = string;

export type MeldType = "chi" | "pon" | "minkan" | "ankan";

export interface Meld {
  type: MeldType;
  /** 3 tiles for chi/pon, 4 for kans. Red fives use "0x". */
  tiles: Tile[];
}

export interface HandInput {
  /** Concealed tiles NOT including the winning tile. */
  concealed: Tile[];
  winTile: Tile;
  melds: Meld[];
}

export type Wind = 1 | 2 | 3 | 4; // 東 南 西 北

export interface WinContext {
  tsumo: boolean;
  riichi: boolean;
  doubleRiichi: boolean;
  ippatsu: boolean;
  /** 海底摸月 (tsumo on last tile). */
  haitei: boolean;
  /** 河底撈魚 (ron on last discard). */
  houtei: boolean;
  rinshan: boolean;
  chankan: boolean;
  tenhou: boolean;
  chiihou: boolean;
  roundWind: Wind;
  seatWind: Wind;
  doraIndicators: Tile[];
  uraDoraIndicators: Tile[];
  /** 3-player only: number of 北 set aside as 抜きドラ. */
  kita: number;
  honba: number;
  riichiSticks: number;
  playerCount: 3 | 4;
}

export interface Rules {
  /** 喰断 (open tanyao). */
  kuitan: boolean;
  /** Count red fives as dora. */
  akaDora: boolean;
  /** 切り上げ満貫: 4han30fu / 3han60fu → mangan. */
  kiriageMangan: boolean;
  /** 数え役満: 13+ han counts as yakuman (otherwise sanbaiman). */
  kazoeYakuman: boolean;
  /** Allow double yakuman (国士13面, 四暗刻単騎, 純正九蓮, 大四喜). */
  doubleYakuman: boolean;
  /** Allow stacking multiple yakuman. */
  multipleYakuman: boolean;
  /** 3-player: tsumo pays as if a 4th player existed and that share is lost (ツモ損). Otherwise the missing share is split (折半). */
  sanmaTsumoLoss: boolean;
}

export const DEFAULT_RULES: Rules = {
  kuitan: true,
  akaDora: true,
  kiriageMangan: false,
  kazoeYakuman: true,
  doubleYakuman: true,
  multipleYakuman: true,
  sanmaTsumoLoss: true,
};

export interface YakuResult {
  /** Stable id, e.g. "riichi", "pinfu", "kokushi". */
  id: string;
  /** Display name in Simplified Chinese, e.g. "立直". */
  name: string;
  /** Han value (for yakuman: 13 per yakuman, 26 for double). */
  han: number;
  yakuman?: boolean;
}

export interface FuItem {
  label: string;
  fu: number;
}

export type LimitName =
  | "mangan"
  | "haneman"
  | "baiman"
  | "sanbaiman"
  | "yakuman"
  | "kazoe-yakuman"
  | null;

export interface Payment {
  /** Ron: amount the discarder pays (incl. honba). */
  ron?: number;
  /** Tsumo by dealer: each non-dealer pays this (incl. honba). */
  tsumoAll?: number;
  /** Tsumo by non-dealer: dealer pays this. */
  tsumoDealer?: number;
  /** Tsumo by non-dealer: each other non-dealer pays this. */
  tsumoNonDealer?: number;
  /** Total gained by the winner, incl. honba and riichi sticks on the table. */
  total: number;
}

export interface ScoreResult {
  ok: true;
  han: number;
  fu: number;
  fuBreakdown: FuItem[];
  yaku: YakuResult[];
  dora: { dora: number; ura: number; aka: number; kita: number };
  yakumanMultiplier: number;
  limit: LimitName;
  /** 基本点 */
  basePoints: number;
  isDealer: boolean;
  payment: Payment;
  /** Human-readable decomposition chosen, e.g. ["123m", "456p", "777z", "11s", "789s"]. */
  decomposition: string[];
  /** Wait shape of the chosen interpretation. */
  wait?: WaitType;
  /** Structured form of `decomposition` (same order): concealed groups first, then called melds. */
  groups?: DecompositionGroup[];
}

export type WaitType = "ryanmen" | "kanchan" | "penchan" | "shanpon" | "tanki" | "kokushi" | "kokushi-13";

export interface DecompositionGroup {
  kind: "sequence" | "triplet" | "pair" | "kokushi" | MeldType;
  tiles: Tile[];
  /** True for called melds (chi/pon/minkan). */
  open: boolean;
  /** The group completed by the winning tile. */
  containsWinTile: boolean;
}

export interface ScoreError {
  ok: false;
  /** Machine code: "invalid-tiles" | "not-complete" | "no-yaku" | "too-many-copies" | ... */
  code: string;
  /** Chinese message for the UI. */
  message: string;
}

export type ScoreOutcome = ScoreResult | ScoreError;
