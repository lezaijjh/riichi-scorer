import type { Rules } from "@/lib/mahjong/types";

export type Seat = number; // index into players; 0 is the first dealer (起家)

export interface GameConfig {
  playerCount: 3 | 4;
  length: "tonpuu" | "hanchan";
  startPoints: number;
  /** 返し点: basis for the final score; the difference to startPoints × players is the oka. */
  returnPoints: number;
  /** Uma by final rank, in thousands of points, e.g. [20, 10, -10, -20]. */
  uma: number[];
  /** End immediately when someone goes below 0 (飛び). */
  tobi: boolean;
  /** Leftover riichi sticks at the end go to first place. */
  leftoverToTop: boolean;
  rules: Rules;
}

export interface WinRecord {
  winner: Seat;
  /** null = tsumo */
  loser: Seat | null;
  han: number;
  fu: number;
  /** >0 for yakuman hands: number of yakuman. Overrides han/fu. */
  yakuman: number;
  /** Optional summary for history, e.g. ["立直", "平和", "ドラ2"]. */
  yaku?: string[];
  /** 包 (pao): seat responsible for a daisangen/daisuushii/suukantsu. */
  pao?: Seat | null;
}

export type GameAction =
  | {
      type: "win";
      wins: WinRecord[];
      /** Seats that declared riichi this hand (stick is paid even if they lost). */
      riichi: Seat[];
      at?: number;
    }
  | {
      type: "draw";
      tenpai: Seat[];
      riichi: Seat[];
      /** Seats that achieved 流し満貫. */
      nagashi?: Seat[];
      at?: number;
    }
  | {
      type: "abortive";
      reason: "kyuushu" | "suufon" | "suucha" | "suukan" | "sanchahou" | "other";
      riichi: Seat[];
      at?: number;
    }
  | {
      type: "adjust";
      deltas: number[];
      note?: string;
      at?: number;
    }
  | { type: "end"; at?: number };

export interface RoundInfo {
  /** 0 = 東, 1 = 南, 2 = 西, 3 = 北 */
  wind: number;
  /** 0-based: 東1局 = 0 */
  number: number;
  honba: number;
}

export interface HandLog {
  action: GameAction;
  round: RoundInfo;
  deltas: number[];
  scoresAfter: number[];
  /** Human readable summary, Chinese. */
  summary: string;
}

export interface FinalResult {
  seat: Seat;
  rank: number;
  points: number;
  /** Final score in thousands, after return/oka/uma. */
  score: number;
}

export interface GameState {
  config: GameConfig;
  players: string[];
  round: RoundInfo;
  dealer: Seat;
  scores: number[];
  /** Riichi sticks on the table (count). */
  pot: number;
  log: HandLog[];
  finished: boolean;
  final: FinalResult[] | null;
}

export interface RoomData {
  config: GameConfig;
  players: string[];
  actions: GameAction[];
}
