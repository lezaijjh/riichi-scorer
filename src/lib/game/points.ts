import type { Rules } from "@/lib/mahjong/types";

export const ceil100 = (x: number) => Math.ceil(x / 100) * 100;

export type LimitLabel = "满贯" | "跳满" | "倍满" | "三倍满" | "役满" | "累计役满" | null;

export function basePoints(
  han: number,
  fu: number,
  yakuman: number,
  rules: Pick<Rules, "kiriageMangan" | "kazoeYakuman">,
): { base: number; limit: LimitLabel } {
  if (yakuman > 0) return { base: 8000 * yakuman, limit: "役满" };
  if (han >= 13) {
    return rules.kazoeYakuman ? { base: 8000, limit: "累计役满" } : { base: 6000, limit: "三倍满" };
  }
  if (han >= 11) return { base: 6000, limit: "三倍满" };
  if (han >= 8) return { base: 4000, limit: "倍满" };
  if (han >= 6) return { base: 3000, limit: "跳满" };
  if (han >= 5) return { base: 2000, limit: "满贯" };
  const raw = fu * 2 ** (han + 2);
  if (raw >= 2000) return { base: 2000, limit: "满贯" };
  if (rules.kiriageMangan && raw >= 1920) return { base: 2000, limit: "满贯" };
  return { base: raw, limit: null };
}

export interface WinPayments {
  /** Amount each payer seat pays (positive), not including honba. */
  bySeat: Map<number, number>;
}

/**
 * Payments for one win, excluding honba and riichi sticks.
 * `seats` are all seats in the game; `dealer` is the current dealer.
 */
export function winPayments(opts: {
  base: number;
  winner: number;
  loser: number | null;
  dealer: number;
  playerCount: 3 | 4;
  sanmaTsumoLoss: boolean;
}): Map<number, number> {
  const { base: B, winner, loser, dealer, playerCount } = opts;
  const isDealer = winner === dealer;
  const pay = new Map<number, number>();
  if (loser !== null) {
    pay.set(loser, ceil100(B * (isDealer ? 6 : 4)));
    return pay;
  }
  const split = playerCount === 3 && !opts.sanmaTsumoLoss;
  for (let s = 0; s < playerCount; s++) {
    if (s === winner) continue;
    let amount: number;
    if (isDealer) {
      amount = ceil100(2 * B) + (split ? ceil100(B) : 0);
    } else if (s === dealer) {
      amount = ceil100(2 * B) + (split ? ceil100(B / 2) : 0);
    } else {
      amount = ceil100(B) + (split ? ceil100(B / 2) : 0);
    }
    pay.set(s, amount);
  }
  return pay;
}

export function honbaUnit(playerCount: 3 | 4, tsumo: boolean): number {
  if (playerCount === 3) return tsumo ? 500 : 1000;
  return tsumo ? 100 : 300;
}
