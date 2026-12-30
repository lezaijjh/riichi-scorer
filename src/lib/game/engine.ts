import { DEFAULT_RULES } from "@/lib/mahjong/types";
import { basePoints, honbaUnit, winPayments } from "./points";
import type {
  FinalResult,
  GameAction,
  GameConfig,
  GameState,
  HandLog,
  RoomData,
  RoundInfo,
  Seat,
  WinRecord,
} from "./types";

export const WIND_NAMES = ["东", "南", "西", "北"];

export function defaultConfig(playerCount: 3 | 4): GameConfig {
  return playerCount === 4
    ? {
        playerCount: 4,
        length: "hanchan",
        startPoints: 25000,
        returnPoints: 30000,
        uma: [20, 10, -10, -20],
        tobi: true,
        leftoverToTop: true,
        rules: { ...DEFAULT_RULES },
      }
    : {
        playerCount: 3,
        length: "hanchan",
        startPoints: 35000,
        returnPoints: 40000,
        uma: [15, 0, -15],
        tobi: true,
        leftoverToTop: true,
        rules: { ...DEFAULT_RULES },
      };
}

export function roundLabel(round: RoundInfo): string {
  const base = `${WIND_NAMES[round.wind]}${round.number + 1}局`;
  return round.honba > 0 ? `${base} ${round.honba}本场` : base;
}

/** Seat wind (1=东 … 4=北) of `seat` given the current dealer. */
export function seatWind(seat: Seat, dealer: Seat, playerCount: number): 1 | 2 | 3 | 4 {
  return ((((seat - dealer) % playerCount) + playerCount) % playerCount + 1) as 1 | 2 | 3 | 4;
}

export function initialState(config: GameConfig, players: string[]): GameState {
  return {
    config,
    players,
    round: { wind: 0, number: 0, honba: 0 },
    dealer: 0,
    scores: players.map(() => config.startPoints),
    pot: 0,
    log: [],
    finished: false,
    final: null,
  };
}

function fmt(n: number) {
  return n.toLocaleString("en-US");
}

function describeWin(w: WinRecord, players: string[]): string {
  const hand =
    w.yakuman > 0
      ? w.yakuman > 1
        ? `${w.yakuman}倍役满`
        : "役满"
      : w.han >= 5
        ? `${w.han}番`
        : `${w.han}番${w.fu}符`;
  return w.loser === null
    ? `${players[w.winner]} 自摸（${hand}）`
    : `${players[w.winner]} 荣和 ${players[w.loser]}（${hand}）`;
}

/**
 * Order winners of a multi-ron by turn order starting from the discarder,
 * so the first one is the one who gets honba and riichi sticks (上家取り).
 */
function orderFromLoser(wins: WinRecord[], loser: Seat, n: number): WinRecord[] {
  return [...wins].sort(
    (a, b) => ((a.winner - loser + n) % n) - ((b.winner - loser + n) % n),
  );
}

export function applyAction(state: GameState, action: GameAction): GameState {
  if (state.finished && action.type !== "adjust") return state;
  const { config } = state;
  const n = config.playerCount;
  const deltas = new Array(n).fill(0) as number[];
  let pot = state.pot;
  const round = state.round;
  let dealerContinues = false;
  let resetHonba = false;
  let advance = true;
  let summary = "";

  const payRiichi = (seats: Seat[]) => {
    for (const s of new Set(seats)) {
      deltas[s] -= 1000;
      pot += 1;
    }
  };

  switch (action.type) {
    case "win": {
      payRiichi(action.riichi);
      const loser = action.wins[0]?.loser ?? null;
      const wins = loser === null ? action.wins.slice(0, 1) : orderFromLoser(action.wins, loser, n);
      wins.forEach((w, i) => {
        const { base } = basePoints(w.han, w.fu, w.yakuman, config.rules);
        const tsumo = w.loser === null;
        const pays = winPayments({
          base,
          winner: w.winner,
          loser: w.loser,
          dealer: state.dealer,
          playerCount: n,
          sanmaTsumoLoss: config.rules.sanmaTsumoLoss,
        });
        const honba = i === 0 ? round.honba * honbaUnit(n, tsumo) : 0;
        if (w.pao != null && w.yakuman > 0 && w.pao !== w.winner) {
          const full = winPayments({
            base,
            winner: w.winner,
            loser: w.pao,
            dealer: state.dealer,
            playerCount: n,
            sanmaTsumoLoss: config.rules.sanmaTsumoLoss,
          }).get(w.pao)!;
          const honbaRon = i === 0 ? round.honba * honbaUnit(n, false) : 0;
          if (tsumo) {
            deltas[w.pao] -= full + honbaRon;
            deltas[w.winner] += full + honbaRon;
          } else {
            const half = full / 2;
            deltas[w.pao] -= half;
            deltas[w.loser!] -= half + honbaRon;
            deltas[w.winner] += full + honbaRon;
          }
        } else {
          for (const [seat, amount] of pays) {
            deltas[seat] -= amount + honba;
            deltas[w.winner] += amount + honba;
          }
        }
        if (i === 0) {
          deltas[w.winner] += pot * 1000;
          pot = 0;
        }
        if (w.winner === state.dealer) dealerContinues = true;
      });
      resetHonba = !dealerContinues;
      summary = wins.map((w) => describeWin(w, state.players)).join("；");
      break;
    }
    case "draw": {
      payRiichi(action.riichi);
      const nagashi = action.nagashi ?? [];
      if (nagashi.length > 0) {
        for (const w of nagashi) {
          const pays = winPayments({
            base: 2000,
            winner: w,
            loser: null,
            dealer: state.dealer,
            playerCount: n,
            sanmaTsumoLoss: config.rules.sanmaTsumoLoss,
          });
          for (const [seat, amount] of pays) {
            deltas[seat] -= amount;
            deltas[w] += amount;
          }
        }
        summary = `流局：${nagashi.map((s) => state.players[s]).join("、")} 流局满贯`;
      } else {
        const tenpai = [...new Set(action.tenpai)];
        const noten = state.players.map((_, i) => i).filter((s) => !tenpai.includes(s));
        const total = n === 4 ? 3000 : 2000;
        if (tenpai.length > 0 && noten.length > 0) {
          const gain = total / tenpai.length;
          const loss = total / noten.length;
          tenpai.forEach((s) => (deltas[s] += gain));
          noten.forEach((s) => (deltas[s] -= loss));
        }
        summary =
          tenpai.length === 0
            ? "流局：全员不听"
            : tenpai.length === n
              ? "流局：全员听牌"
              : `流局：${tenpai.map((s) => state.players[s]).join("、")} 听牌`;
      }
      dealerContinues = action.tenpai.includes(state.dealer);
      break;
    }
    case "abortive": {
      payRiichi(action.riichi);
      dealerContinues = true;
      const names: Record<string, string> = {
        kyuushu: "九种九牌",
        suufon: "四风连打",
        suucha: "四家立直",
        suukan: "四杠散了",
        sanchahou: "三家和",
        other: "途中流局",
      };
      summary = `途中流局：${names[action.reason]}`;
      break;
    }
    case "adjust": {
      action.deltas.forEach((d, i) => (deltas[i] += d || 0));
      advance = false;
      summary = `手动调整${action.note ? `：${action.note}` : ""}`;
      break;
    }
    case "end": {
      return finish({ ...state });
    }
  }

  const scores = state.scores.map((s, i) => s + deltas[i]);
  const log: HandLog = { action, round, deltas, scoresAfter: scores, summary };
  let next: GameState = { ...state, scores, pot, log: [...state.log, log] };

  if (state.finished) return finish(next);
  if (advance) {
    if (dealerContinues) {
      next.round = { ...round, honba: round.honba + 1 };
    } else {
      const dealer = (state.dealer + 1) % n;
      const wind = dealer === 0 ? round.wind + 1 : round.wind;
      next.dealer = dealer;
      next.round = { wind, number: dealer, honba: resetHonba ? 0 : round.honba + 1 };
    }
    const lastWind = config.length === "tonpuu" ? 1 : 2;
    if (config.tobi && scores.some((s) => s < 0)) {
      next = finish(next);
    } else if (next.round.wind >= lastWind) {
      next = finish(next);
    }
  }
  return next;
}

function finish(state: GameState): GameState {
  const { config } = state;
  const n = config.playerCount;
  const points = [...state.scores];
  const order = points
    .map((p, seat) => ({ p, seat }))
    .sort((a, b) => b.p - a.p || a.seat - b.seat)
    .map((x) => x.seat);
  let pot = state.pot;
  if (config.leftoverToTop && pot > 0) {
    points[order[0]] += pot * 1000;
    pot = 0;
  }
  const oka = ((config.returnPoints - config.startPoints) * n) / 1000;
  const final: FinalResult[] = order.map((seat, rank) => {
    const raw = (points[seat] - config.returnPoints) / 1000 + (config.uma[rank] ?? 0) + (rank === 0 ? oka : 0);
    return { seat, rank, points: points[seat], score: Math.round(raw * 10) / 10 };
  });
  return { ...state, scores: points, pot, finished: true, final };
}

export function replay(room: RoomData): GameState {
  let state = initialState(room.config, room.players);
  for (const action of room.actions) state = applyAction(state, action);
  return state;
}

/** Score change each seat would see if `action` were applied now. */
export function previewDeltas(state: GameState, action: GameAction): number[] {
  const next = applyAction({ ...state, finished: false, final: null }, action);
  // Use the hand log so end-of-game adjustments (leftover sticks) do not skew the preview.
  return next.log[next.log.length - 1]?.deltas ?? state.scores.map(() => 0);
}

export function formatPoints(n: number) {
  return fmt(n);
}
