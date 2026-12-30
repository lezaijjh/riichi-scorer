#!/usr/bin/env python3
"""
Differential-testing oracle backed by the `mahjong` pip package (MahjongRepository).

Reads a JSON array of cases on stdin and writes a JSON array of results to stdout.

Case:   {"concealed": [...], "winTile": "5m", "melds": [{"type": "chi", "tiles": [...]}],
         "ctx": <WinContext as in src/lib/mahjong/types.ts>}
Result: {"error": str | None, "han": int, "fu": int, "yaku": [[key, han], ...],
         "cost": {...}, "fuDetails": [...]}

Optional rules mirror DEFAULT_RULES in types.ts: kuitan on, aka on, kiriage off,
kazoe yakuman (capped at 1x), double yakuman on; the library stacks multiple yakuman.
"""
import json
import sys

from mahjong.constants import EAST
from mahjong.hand_calculating.hand import HandCalculator
from mahjong.hand_calculating.hand_config import HandConfig, HandConstants, OptionalRules
from mahjong.meld import Meld

SUITS = "mpsz"


def kind_of(tile: str) -> int:
    n, s = int(tile[0]), tile[1]
    if n == 0:
        n = 5
    return SUITS.index(s) * 9 + n - 1


class Allocator:
    """Hands out distinct 136-format ids; red fives get the library's aka ids (16, 52, 88)."""

    def __init__(self) -> None:
        self.used: set[int] = set()

    def take(self, tile: str) -> int:
        k = kind_of(tile)
        if tile[0] == "0":
            tid = k * 4
            if tid in self.used:
                raise ValueError(f"duplicate red five {tile}")
            self.used.add(tid)
            return tid
        start = 1 if tile[0] == "5" and tile[1] != "z" else 0
        for c in range(start, 4):
            tid = k * 4 + c
            if tid not in self.used:
                self.used.add(tid)
                return tid
        raise ValueError(f"too many copies of {tile}")


def indicator_id(tile: str) -> int:
    k = kind_of(tile)
    return k * 4 if tile[0] == "0" else k * 4 + (3 if tile[0] == "5" and tile[1] != "z" else 1)


def run_case(case: dict) -> dict:
    ctx = case["ctx"]
    alloc = Allocator()
    melds = []
    all_ids = []
    for m in case["melds"]:
        ids = [alloc.take(t) for t in m["tiles"]]
        all_ids += ids
        t = m["type"]
        if t == "chi":
            melds.append(Meld(Meld.CHI, ids, opened=True))
        elif t == "pon":
            melds.append(Meld(Meld.PON, ids, opened=True))
        elif t == "minkan":
            melds.append(Meld(Meld.KAN, ids, opened=True))
        else:
            melds.append(Meld(Meld.KAN, ids, opened=False))
    concealed = [alloc.take(t) for t in case["concealed"]]
    win = alloc.take(case["winTile"])
    all_ids += concealed + [win]

    riichi = ctx["riichi"] or ctx["doubleRiichi"]
    options = OptionalRules(
        has_open_tanyao=True,
        has_aka_dora=True,
        has_double_yakuman=True,
        kazoe_limit=HandConstants.KAZOE_LIMITED,
        kiriage=False,
        fu_for_open_pinfu=True,
        fu_for_pinfu_tsumo=False,
        is_three_player=ctx["playerCount"] == 3,
    )
    config = HandConfig(
        is_tsumo=ctx["tsumo"],
        is_riichi=riichi,
        is_daburu_riichi=ctx["doubleRiichi"],
        is_ippatsu=ctx["ippatsu"],
        is_rinshan=ctx["rinshan"],
        is_chankan=ctx["chankan"],
        is_haitei=ctx["haitei"],
        is_houtei=ctx["houtei"],
        is_tenhou=ctx["tenhou"],
        is_chiihou=ctx["chiihou"],
        player_wind=EAST + ctx["seatWind"] - 1,
        round_wind=EAST + ctx["roundWind"] - 1,
        kyoutaku_number=ctx["riichiSticks"],
        tsumi_number=ctx["honba"],
        num_nuki_dora=ctx.get("kita", 0),
        options=options,
    )
    result = HandCalculator.estimate_hand_value(
        all_ids,
        win,
        melds=melds,
        dora_indicators=[indicator_id(t) for t in ctx["doraIndicators"]],
        ura_dora_indicators=[indicator_id(t) for t in ctx["uraDoraIndicators"]],
        config=config,
    )
    if result.error:
        return {"error": result.error}
    keys = {id(v): k for k, v in vars(config.yaku).items()}
    return {
        "error": None,
        "han": result.han,
        "fu": result.fu,
        "yaku": [[keys.get(id(y), y.name), y.han_open if result.is_open_hand else y.han_closed] for y in result.yaku],
        "cost": result.cost,
        "fuDetails": result.fu_details,
    }


def main() -> None:
    cases = json.load(sys.stdin)
    out = []
    for case in cases:
        try:
            out.append(run_case(case))
        except Exception as e:  # noqa: BLE001
            out.append({"error": f"exception: {e!r}"})
    json.dump(out, sys.stdout)


if __name__ == "__main__":
    main()
