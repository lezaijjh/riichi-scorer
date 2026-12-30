/**
 * Differential test against the Python `mahjong` library (scripts/oracle/oracle.py).
 *
 *   python3 -m venv scripts/oracle/.venv && scripts/oracle/.venv/bin/pip install -r scripts/oracle/requirements.txt
 *   ORACLE=1 npx vitest run src/lib/mahjong/oracle.test.ts
 *
 * Optional env: ORACLE_N (case count, default 4000), ORACLE_SEED (default 20261230).
 * Mismatches are written to scripts/oracle/mismatches.json.
 *
 * Documented convention differences (counted as "known", not failures) are listed in KNOWN_DIFFERENCES.
 */
import { spawnSync } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { calculateScore } from "./score";
import { indexToTile } from "./tiles";
import { DEFAULT_RULES, type HandInput, type Meld, type ScoreOutcome, type WinContext } from "./types";

const ROOT = process.cwd();
const PY = path.join(ROOT, "scripts/oracle/.venv/bin/python");
const SCRIPT = path.join(ROOT, "scripts/oracle/oracle.py");

interface Case extends HandInput {
  ctx: WinContext;
  kind: string;
}

interface OracleResult {
  error: string | null;
  han?: number;
  fu?: number;
  yaku?: [string, number][];
  cost?: {
    main: number;
    additional: number;
    main_bonus: number;
    additional_bonus: number;
    kyoutaku_bonus: number;
    total: number;
    yaku_level: string;
  };
  fuDetails?: { fu: number; reason: string }[];
}

const ORACLE_YAKU: Record<string, string | null> = {
  tsumo: "menzen-tsumo",
  riichi: "riichi",
  ippatsu: "ippatsu",
  chankan: "chankan",
  rinshan: "rinshan",
  haitei: "haitei",
  houtei: "houtei",
  daburu_riichi: "double-riichi",
  pinfu: "pinfu",
  tanyao: "tanyao",
  iipeiko: "iipeikou",
  haku: "yakuhai-haku",
  hatsu: "yakuhai-hatsu",
  chun: "yakuhai-chun",
  seat_wind_east: "seat-wind",
  seat_wind_south: "seat-wind",
  seat_wind_west: "seat-wind",
  seat_wind_north: "seat-wind",
  round_wind_east: "round-wind",
  round_wind_south: "round-wind",
  round_wind_west: "round-wind",
  round_wind_north: "round-wind",
  sanshoku: "sanshoku",
  ittsu: "ittsu",
  chantai: "chanta",
  honroto: "honroutou",
  toitoi: "toitoi",
  sanankou: "sanankou",
  sankantsu: "sankantsu",
  sanshoku_douko: "sanshoku-doukou",
  chiitoitsu: "chiitoitsu",
  shosangen: "shousangen",
  honitsu: "honitsu",
  junchan: "junchan",
  ryanpeiko: "ryanpeikou",
  chinitsu: "chinitsu",
  kokushi: "kokushi",
  chuuren_poutou: "chuuren",
  suuankou: "suuankou",
  daisangen: "daisangen",
  shosuushi: "shousuushii",
  ryuisou: "ryuuiisou",
  suukantsu: "suukantsu",
  tsuisou: "tsuuiisou",
  chinroto: "chinroutou",
  daisuushi: "daisuushii",
  daburu_kokushi: "kokushi-13",
  suuankou_tanki: "suuankou-tanki",
  daburu_chuuren_poutou: "junsei-chuuren",
  tenhou: "tenhou",
  chiihou: "chiihou",
  dora: null,
  aka_dora: null,
  ura_dora: null,
};

// ---------------------------------------------------------------------------
// Random winning-hand generator
// ---------------------------------------------------------------------------

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Rand = () => number;
const int = (r: Rand, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
const pick = <T,>(r: Rand, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];
const chance = (r: Rand, p: number) => r() < p;

interface GenGroup {
  kind: "seq" | "trip" | "pair";
  idx: number;
}

function weighted<T>(r: Rand, entries: [T, number][]): T {
  const total = entries.reduce((s, [, w]) => s + w, 0);
  let x = r() * total;
  for (const [v, w] of entries) {
    if ((x -= w) < 0) return v;
  }
  return entries[entries.length - 1][0];
}

function genCase(r: Rand): Case | null {
  const playerCount: 3 | 4 = chance(r, 0.15) ? 3 : 4;
  const allowed = (i: number) => playerCount === 4 || !(i >= 1 && i <= 7);
  const counts = new Array<number>(34).fill(0);
  const kind = weighted(r, [
    ["standard", 85],
    ["chiitoitsu", 8],
    ["kokushi", 3],
    ["chuuren", 3],
    ["allHonors", 1],
  ] as [string, number][]);

  let closedTiles: number[] = [];
  const meldList: Meld[] = [];
  let menzen = true;

  if (kind === "standard" || kind === "allHonors") {
    // Tile pool biases to reach flushes, chanta, honor yaku etc.
    const style = kind === "allHonors" ? "honors" : weighted(r, [
      ["any", 50],
      ["flush", 20],
      ["terminal", 12],
      ["honors", 8],
      ["simples", 10],
    ] as [string, number][]);
    const flushSuit = pick(r, playerCount === 3 ? [1, 2] : [0, 1, 2]);
    const flushHonors = chance(r, 0.5);
    const inPool = (i: number): boolean => {
      if (!allowed(i)) return false;
      switch (style) {
        case "flush":
          return i >= 27 ? flushHonors : Math.floor(i / 9) === flushSuit;
        case "terminal":
          return i >= 27 || i % 9 === 0 || i % 9 === 8 || i % 9 === 1 || i % 9 === 2 || i % 9 === 6 || i % 9 === 7;
        case "honors":
          return kind === "allHonors" ? i >= 27 : i >= 27 || chance(r, 0.3);
        case "simples":
          return i < 27 && i % 9 !== 0 && i % 9 !== 8;
        default:
          return true;
      }
    };
    const groups: GenGroup[] = [];
    const tryGroup = (g: GenGroup): boolean => {
      const tiles = g.kind === "seq" ? [g.idx, g.idx + 1, g.idx + 2] : g.kind === "trip" ? [g.idx, g.idx, g.idx] : [g.idx, g.idx];
      const add = new Array<number>(34).fill(0);
      for (const t of tiles) add[t]++;
      if (tiles.some((t) => !inPool(t) || counts[t] + add[t] > 4)) return false;
      if (style === "terminal" && g.kind === "seq" && !(g.idx % 9 === 0 || g.idx % 9 === 6)) return false;
      for (const t of tiles) counts[t]++;
      groups.push(g);
      return true;
    };
    for (let s = 0; s < 4; s++) {
      let placed = false;
      for (let attempt = 0; attempt < 100 && !placed; attempt++) {
        if (chance(r, kind === "allHonors" ? 0 : 0.55)) {
          const suit = int(r, 0, 2);
          placed = tryGroup({ kind: "seq", idx: suit * 9 + int(r, 0, 6) });
        } else {
          placed = tryGroup({ kind: "trip", idx: int(r, 0, 33) });
        }
      }
      if (!placed) return null;
    }
    let pairPlaced = false;
    for (let attempt = 0; attempt < 100 && !pairPlaced; attempt++) {
      pairPlaced = tryGroup({ kind: "pair", idx: int(r, 0, 33) });
    }
    if (!pairPlaced) return null;

    const nMelds = weighted(r, [
      [0, 45],
      [1, 20],
      [2, 15],
      [3, 12],
      [4, 8],
    ] as [number, number][]);
    const setIdx = [0, 1, 2, 3].sort(() => r() - 0.5).slice(0, nMelds);
    groups.forEach((g, gi) => {
      if (!setIdx.includes(gi)) {
        if (g.kind === "seq") closedTiles.push(g.idx, g.idx + 1, g.idx + 2);
        else if (g.kind === "trip") closedTiles.push(g.idx, g.idx, g.idx);
        else closedTiles.push(g.idx, g.idx);
        return;
      }
      const t = indexToTile(g.idx);
      if (g.kind === "seq") {
        meldList.push({ type: "chi", tiles: [t, indexToTile(g.idx + 1), indexToTile(g.idx + 2)] });
        menzen = false;
      } else {
        const canKan = counts[g.idx] < 4;
        const type = canKan ? weighted(r, [["pon", 55], ["minkan", 20], ["ankan", 25]] as [Meld["type"], number][]) : "pon";
        if (type !== "pon") counts[g.idx]++;
        if (type !== "ankan") menzen = false;
        meldList.push({ type, tiles: new Array(type === "pon" ? 3 : 4).fill(t) });
      }
    });
  } else if (kind === "chiitoitsu") {
    const kinds = new Set<number>();
    while (kinds.size < 7) {
      const i = int(r, 0, 33);
      if (allowed(i)) kinds.add(i);
    }
    for (const k of kinds) closedTiles.push(k, k);
  } else if (kind === "kokushi") {
    const ks = [0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33];
    closedTiles = [...ks, pick(r, ks)];
  } else {
    const suit = pick(r, playerCount === 3 ? [1, 2] : [0, 1, 2]);
    const base = [3, 1, 1, 1, 1, 1, 1, 1, 3];
    base[int(r, 0, 8)]++;
    base.forEach((n, k) => {
      for (let c = 0; c < n; c++) closedTiles.push(suit * 9 + k);
    });
  }

  // Win tile: any concealed tile.
  const winIdx = pick(r, closedTiles);
  closedTiles.splice(closedTiles.indexOf(winIdx), 1);
  let concealed = closedTiles.map(indexToTile);
  let winTile = indexToTile(winIdx);

  // Red fives: at most one per suit, anywhere in the hand.
  for (const suit of ["m", "p", "s"]) {
    const five = `5${suit}`;
    // With aka dora only three plain fives exist per suit.
    const fours = [...concealed, winTile, ...meldList.flatMap((m) => m.tiles)].filter((t) => t === five).length === 4;
    if (!fours && !chance(r, 0.35)) continue;
    const spots: (() => void)[] = [];
    concealed.forEach((t, i) => t === five && spots.push(() => (concealed[i] = `0${suit}`)));
    if (winTile === five) spots.push(() => (winTile = `0${suit}`));
    meldList.forEach((m) => m.tiles.forEach((t, i) => t === five && spots.push(() => (m.tiles[i] = `0${suit}`))));
    if (spots.length) pick(r, spots)();
  }
  concealed = [...concealed].sort(() => r() - 0.5);

  const tsumo = chance(r, 0.5);
  const riichi = menzen && chance(r, 0.45);
  const doubleRiichi = riichi && chance(r, 0.1);
  const ippatsu = riichi && chance(r, 0.2);
  const haitei = tsumo && chance(r, 0.06);
  const houtei = !tsumo && chance(r, 0.06);
  const allTiles = [...concealed, winTile, ...meldList.flatMap((m) => m.tiles)];
  const northCount = allTiles.filter((t) => t === "4z").length;
  const kita = playerCount === 3 && chance(r, 0.4) ? int(r, 0, Math.min(2, 4 - northCount)) : 0;
  const hasKan = meldList.some((m) => m.type === "minkan" || m.type === "ankan");
  const rinshan = tsumo && (hasKan || kita > 0) && !haitei && !ippatsu && chance(r, 0.3);
  const chankan = !tsumo && !houtei && chance(r, 0.04);
  const seatWind = int(r, 1, playerCount === 3 ? 3 : 4) as WinContext["seatWind"];
  const roundWind = int(r, 1, playerCount === 3 ? 2 : 4) as WinContext["roundWind"];
  const firstTurn = meldList.length === 0 && tsumo && !riichi && !haitei && !rinshan && chance(r, 0.03);
  const randomIndicator = () => {
    for (;;) {
      const i = int(r, 0, 33);
      if (!allowed(i)) continue;
      const t = indexToTile(i);
      return t[0] === "5" && t[1] !== "z" && chance(r, 0.2) ? `0${t[1]}` : t;
    }
  };
  const nInd = int(r, 1, 3);
  const doraIndicators = Array.from({ length: nInd }, randomIndicator);
  const uraDoraIndicators = riichi ? Array.from({ length: nInd }, randomIndicator) : [];

  return {
    kind,
    concealed,
    winTile,
    melds: meldList,
    ctx: {
      tsumo,
      riichi: riichi && !doubleRiichi,
      doubleRiichi,
      ippatsu,
      haitei,
      houtei,
      rinshan,
      chankan,
      tenhou: firstTurn && seatWind === 1,
      chiihou: firstTurn && seatWind !== 1,
      roundWind,
      seatWind,
      doraIndicators,
      uraDoraIndicators,
      kita,
      // 3-player honba conventions differ between us (Mahjong Soul: 1000) and the oracle (200 on ron).
      honba: playerCount === 4 ? int(r, 0, 3) : 0,
      riichiSticks: int(r, 0, 2),
      playerCount,
    },
  };
}

// ---------------------------------------------------------------------------
// Comparison
// ---------------------------------------------------------------------------

interface Mismatch {
  case: Case;
  ours: ScoreOutcome;
  theirs: OracleResult;
  reasons: string[];
}

/**
 * Convention differences we keep on purpose. Each returns a reason string when it explains a mismatch.
 */
const KNOWN_DIFFERENCES: ((c: Case, ours: ScoreOutcome, theirs: OracleResult) => string | null)[] = [];

function compare(c: Case, ours: ScoreOutcome, theirs: OracleResult): string[] {
  const reasons: string[] = [];
  if (!ours.ok || theirs.error) {
    const oursNoYaku = !ours.ok && ours.code === "no-yaku";
    const theirsNoYaku = theirs.error === "no_yaku";
    if (!ours.ok && theirs.error && oursNoYaku === theirsNoYaku) return [];
    reasons.push(`outcome: ours=${ours.ok ? "ok" : ours.code} theirs=${theirs.error ?? "ok"}`);
    return reasons;
  }
  if (ours.han !== theirs.han) reasons.push(`han ${ours.han} vs ${theirs.han}`);
  if (ours.yakumanMultiplier === 0 && ours.fu !== theirs.fu) reasons.push(`fu ${ours.fu} vs ${theirs.fu}`);
  const ourYaku = ours.yaku.map((y) => `${y.id}:${y.han}`).sort();
  const theirYaku = (theirs.yaku ?? [])
    .filter(([k]) => ORACLE_YAKU[k] !== null)
    .map(([k, h]) => `${ORACLE_YAKU[k] ?? `?${k}`}:${h}`)
    .sort();
  if (ourYaku.join() !== theirYaku.join()) reasons.push(`yaku [${ourYaku}] vs [${theirYaku}]`);
  const cost = theirs.cost!;
  const p = ours.payment;
  const main = cost.main + cost.main_bonus;
  const add = cost.additional + cost.additional_bonus;
  if (!c.ctx.tsumo) {
    if (p.ron !== main) reasons.push(`ron ${p.ron} vs ${main}`);
  } else if (ours.isDealer) {
    if (p.tsumoAll !== main || p.tsumoAll !== add) reasons.push(`tsumoAll ${p.tsumoAll} vs ${main}/${add}`);
  } else if (p.tsumoDealer !== main || p.tsumoNonDealer !== add) {
    reasons.push(`tsumo ${p.tsumoDealer}/${p.tsumoNonDealer} vs ${main}/${add}`);
  }
  if (p.total !== cost.total) reasons.push(`total ${p.total} vs ${cost.total}`);
  return reasons;
}

const enabled = process.env.ORACLE === "1" && existsSync(PY);

describe.skipIf(!enabled)("differential test vs python mahjong", () => {
  it("matches the oracle on random winning hands", () => {
    const n = Number(process.env.ORACLE_N ?? 4000);
    const seed = Number(process.env.ORACLE_SEED ?? 20261230);
    const r = mulberry32(seed);
    const cases: Case[] = [];
    while (cases.length < n) {
      const c = genCase(r);
      if (c) cases.push(c);
    }
    const proc = spawnSync(PY, [SCRIPT], {
      input: JSON.stringify(cases),
      encoding: "utf8",
      maxBuffer: 1 << 28,
    });
    if (proc.status !== 0) throw new Error(proc.stderr);
    const theirs: OracleResult[] = JSON.parse(proc.stdout);

    const mismatches: Mismatch[] = [];
    const known: Record<string, number> = {};
    let scored = 0;
    let noYaku = 0;
    for (let i = 0; i < cases.length; i++) {
      const c = cases[i];
      const ours = calculateScore(c, c.ctx, DEFAULT_RULES);
      if (ours.ok) scored++;
      else if (ours.code === "no-yaku") noYaku++;
      const reasons = compare(c, ours, theirs[i]);
      if (reasons.length === 0) continue;
      const k = KNOWN_DIFFERENCES.map((f) => f(c, ours, theirs[i])).find(Boolean);
      if (k) {
        known[k] = (known[k] ?? 0) + 1;
        continue;
      }
      mismatches.push({ case: c, ours, theirs: theirs[i], reasons });
    }
    writeFileSync(path.join(ROOT, "scripts/oracle/mismatches.json"), JSON.stringify(mismatches, null, 2));
    const summary = {
      cases: n,
      scored,
      noYaku,
      knownDifferences: known,
      mismatches: mismatches.length,
      mismatchRate: `${((100 * mismatches.length) / n).toFixed(2)}%`,
      sample: mismatches.slice(0, 5).map((m) => m.reasons),
    };
    console.log(JSON.stringify(summary, null, 2));
    expect(mismatches.length).toBe(0);
  }, 600_000);
});
