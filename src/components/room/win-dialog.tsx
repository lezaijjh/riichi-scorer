"use client";

import { ArrowLeft, Loader2 } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Calculator, useScore } from "@/components/calculator";
import { DEFAULT_CONTEXT, type ContextDraft } from "@/components/context-form";
import { EMPTY_DRAFT, type HandDraft } from "@/components/hand-editor";
import { ScoreResultCompact } from "@/components/score-result";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { previewDeltas, seatWind, WIND_NAMES } from "@/lib/game/engine";
import { basePoints } from "@/lib/game/points";
import type { GameAction, GameState, WinRecord } from "@/lib/game/types";
import { cn } from "@/lib/utils";
import { DeltaPreview, SeatToggles } from "./seat-toggle";

const FU_OPTIONS = [20, 25, 30, 40, 50, 60, 70, 80, 90, 100, 110];
const HAN_OPTIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];
const PAO_YAKU = new Set(["daisangen", "daisuushii", "suukantsu"]);

interface Manual {
  han: number;
  fu: number;
  yakuman: number;
}

function manualLabel(m: Manual): string {
  if (m.yakuman > 0) return m.yakuman > 1 ? `${m.yakuman}倍役满` : "役满";
  return m.han >= 5 ? `${m.han}番` : `${m.han}番${m.fu}符`;
}

export function WinDialog({
  open,
  onOpenChange,
  state,
  saving,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  state: GameState;
  saving: boolean;
  onSubmit: (action: GameAction) => Promise<boolean>;
}) {
  const players = state.players;
  const n = players.length;
  const [step, setStep] = useState<"who" | "score">("who");
  const [tsumo, setTsumo] = useState(false);
  const [winners, setWinners] = useState<number[]>([]);
  const [loser, setLoser] = useState<number[]>([]);
  const [riichi, setRiichi] = useState<number[]>([]);
  const [records, setRecords] = useState<WinRecord[]>([]);
  const [current, setCurrent] = useState(0);

  const [method, setMethod] = useState<"tiles" | "manual">("manual");
  const [draft, setDraft] = useState<HandDraft>(EMPTY_DRAFT);
  const [ctx, setCtx] = useState<ContextDraft>(DEFAULT_CONTEXT);
  const [manual, setManual] = useState<Manual>({ han: 1, fu: 30, yakuman: 0 });
  const [pao, setPao] = useState<number[]>([]);

  const winner = winners[current];
  const outcome = useScore(draft, ctx, state.config.rules);

  function resetAll() {
    setStep("who");
    setTsumo(false);
    setWinners([]);
    setLoser([]);
    setRiichi([]);
    setRecords([]);
    setCurrent(0);
    resetScore();
  }

  function resetScore() {
    setMethod("manual");
    setDraft(EMPTY_DRAFT);
    setManual({ han: 1, fu: 30, yakuman: 0 });
    setPao([]);
  }

  function applyRiichi(next: number[], seat = winner) {
    setRiichi(next);
    const declared = seat != null && next.includes(seat);
    setCtx((c) => ({
      ...c,
      riichi: declared,
      doubleRiichi: declared ? c.doubleRiichi : false,
      ippatsu: declared ? c.ippatsu : false,
    }));
  }

  function beginScore(index: number, seat: number) {
    resetScore();
    const declared = riichi.includes(seat);
    setCtx({
      ...DEFAULT_CONTEXT,
      tsumo,
      riichi: declared,
      doubleRiichi: false,
      roundWind: (Math.min(state.round.wind, 3) + 1) as 1 | 2 | 3 | 4,
      seatWind: seatWind(seat, state.dealer, n),
      kita: 0,
      honba: state.round.honba,
      riichiSticks: state.pot,
      playerCount: n as 3 | 4,
    });
    setCurrent(index);
    setStep("score");
  }

  function proceedFromWho() {
    if (winners.length === 0) return toast.warning("请选择和了的人");
    if (!tsumo && loser.length === 0) return toast.warning("请选择放铳的人");
    if (!tsumo && winners.includes(loser[0])) return toast.warning("和了的人不能同时放铳");
    const ordered = tsumo
      ? winners.slice(0, 1)
      : [...winners].sort((a, b) => ((a - loser[0] + n) % n) - ((b - loser[0] + n) % n));
    setWinners(ordered);
    setRecords([]);
    beginScore(0, ordered[0]);
  }

  const paoEligible =
    method === "tiles"
      ? outcome?.ok === true && outcome.yaku.some((y) => PAO_YAKU.has(y.id))
      : manual.yakuman > 0;

  function currentRecord(): WinRecord | null {
    if (winner == null) return null;
    const loserSeat = tsumo ? null : loser[0];
    const paoSeat = paoEligible && pao.length === 1 && pao[0] !== winner ? pao[0] : null;
    if (method === "tiles") {
      if (!outcome?.ok) return null;
      const dora = outcome.dora;
      const yaku = [
        ...outcome.yaku.map((y) => y.name),
        ...(outcome.yakumanMultiplier === 0
          ? [
              dora.dora ? `宝牌${dora.dora}` : "",
              dora.ura ? `里宝牌${dora.ura}` : "",
              dora.aka ? `赤宝牌${dora.aka}` : "",
              dora.kita ? `拔北${dora.kita}` : "",
            ].filter(Boolean)
          : []),
      ];
      return {
        winner,
        loser: loserSeat,
        han: outcome.han,
        fu: outcome.fu,
        yakuman: outcome.yakumanMultiplier,
        yaku,
        pao: paoSeat,
      };
    }
    if (manual.yakuman === 0 && (manual.han < 1 || manual.fu < 20)) return null;
    return {
      winner,
      loser: loserSeat,
      han: manual.yakuman > 0 ? 0 : manual.han,
      fu: manual.yakuman > 0 ? 0 : manual.fu,
      yakuman: manual.yakuman,
      yaku: [manualLabel(manual)],
      pao: paoSeat,
    };
  }

  const record = step === "score" ? currentRecord() : null;

  async function acceptRecord() {
    if (!record) return;
    const nextRecords = [...records, record];
    if (current + 1 < winners.length) {
      setRecords(nextRecords);
      beginScore(current + 1, winners[current + 1]);
      return;
    }
    const action: GameAction = { type: "win", wins: nextRecords, riichi };
    const ok = await onSubmit(action);
    if (ok) {
      onOpenChange(false);
      resetAll();
    }
  }

  const preview = useMemo(() => {
    if (!record) return null;
    const wins = [...records, record];
    if (current + 1 < winners.length) return null;
    return previewDeltas(state, { type: "win", wins, riichi });
  }, [record, records, current, winners.length, state, riichi]);

  const manualPoints = basePoints(manual.han, manual.fu, manual.yakuman, state.config.rules);
  const winnerRiichi = winner != null && riichi.includes(winner);
  const riichiNames = riichi.map((s) => players[s]).join("、");

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) resetAll();
      }}
    >
      <DialogContent
        className={cn(
          "flex max-h-[92dvh] flex-col gap-0 overflow-hidden p-0",
          step === "score" ? "sm:max-w-4xl" : "sm:max-w-lg",
        )}
      >
        {step === "who" ? (
          <>
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
              <DialogHeader>
                <DialogTitle>记录和了</DialogTitle>
                <DialogDescription>先选和了方式与相关的人，下一步再算番。</DialogDescription>
              </DialogHeader>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { v: false, label: "荣和" },
                  { v: true, label: "自摸" },
                ].map((o) => (
                  <button
                    key={o.label}
                    type="button"
                    onClick={() => {
                      setTsumo(o.v);
                      setWinners((w) => w.slice(0, 1));
                      if (o.v) setLoser([]);
                    }}
                    className={cn(
                      "rounded-lg border px-3 py-2 text-sm",
                      tsumo === o.v ? "border-primary bg-primary text-primary-foreground" : "hover:bg-accent",
                    )}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
              <div className="space-y-1.5">
                <div className="text-xs font-medium text-muted-foreground">
                  和了{!tsumo && n === 4 ? "（一炮多响可多选）" : ""}
                </div>
                <SeatToggles
                  players={players}
                  dealer={state.dealer}
                  selected={winners}
                  onChange={setWinners}
                  multiple={!tsumo && n === 4}
                  disabled={!tsumo ? loser : []}
                />
              </div>
              {!tsumo && (
                <div className="space-y-1.5">
                  <div className="text-xs font-medium text-muted-foreground">放铳</div>
                  <SeatToggles
                    players={players}
                    dealer={state.dealer}
                    selected={loser}
                    onChange={(s) => {
                      setLoser(s);
                      setWinners((w) => w.filter((x) => !s.includes(x)));
                    }}
                    multiple={false}
                    tone="rose"
                  />
                </div>
              )}
              <div className="space-y-1.5 rounded-lg border border-amber-300 bg-amber-50 p-3">
                <div className="text-sm font-medium text-amber-950">立直宣言</div>
                <p className="text-xs text-amber-800">和上面的和了、放铳分开勾选。立直者各付 1000 点，没和了也会留下立直棒。</p>
                <SeatToggles players={players} dealer={state.dealer} selected={riichi} onChange={setRiichi} tone="amber" />
              </div>
            </div>
            <DialogFooter className="mx-0 mb-0 rounded-none">
              <Button className="w-full sm:w-auto" onClick={proceedFromWho}>
                下一步：算番
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
              <DialogHeader>
                <DialogTitle>
                  {players[winner]} 和了
                  {winners.length > 1 ? `（${current + 1}/${winners.length}）` : ""}
                </DialogTitle>
                <DialogDescription>
                  {WIND_NAMES[seatWind(winner, state.dealer, n) - 1]}家 ·{" "}
                  {tsumo ? "自摸" : `荣和 ${players[loser[0]]}`} · 场风{WIND_NAMES[state.round.wind]} · 本场 {state.round.honba}
                  {state.pot > 0 ? ` · 场供 ${state.pot}` : ""}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-sm font-medium text-amber-950">立直：{riichi.length ? riichiNames : "无"}</div>
                </div>
                <SeatToggles
                  players={players}
                  dealer={state.dealer}
                  selected={riichi}
                  onChange={(next) => applyRiichi(next)}
                  tone="amber"
                />
              </div>

              <div className="flex gap-2">
                {(
                  [
                    { v: "manual", label: "直接填番符" },
                    { v: "tiles", label: "按牌面算番" },
                  ] as const
                ).map((o) => (
                  <button
                    key={o.v}
                    type="button"
                    onClick={() => setMethod(o.v)}
                    className={cn(
                      "flex-1 rounded-lg border px-3 py-2 text-sm",
                      method === o.v ? "border-primary bg-primary text-primary-foreground" : "hover:bg-accent",
                    )}
                  >
                    {o.label}
                  </button>
                ))}
              </div>

              {method === "tiles" ? (
                <Calculator
                  draft={draft}
                  onDraftChange={setDraft}
                  ctx={ctx}
                  onCtxChange={setCtx}
                  rules={state.config.rules}
                  outcome={outcome}
                  lockSeats
                  lockTable
                  hideRiichi
                  mobileBar="none"
                />
              ) : (
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <Label>番数</Label>
                    <div className="flex flex-wrap gap-1.5">
                      {HAN_OPTIONS.map((h) => (
                        <button
                          key={h}
                          type="button"
                          onClick={() => setManual({ ...manual, han: h, yakuman: 0 })}
                          className={cn(
                            "min-w-10 rounded-lg border px-2 py-1.5 text-sm tabular-nums",
                            manual.yakuman === 0 && manual.han === h
                              ? "border-primary bg-primary text-primary-foreground"
                              : "hover:bg-accent",
                          )}
                        >
                          {h}
                        </button>
                      ))}
                    </div>
                  </div>
                  {manual.yakuman === 0 && manual.han < 5 && (
                    <div className="space-y-1.5">
                      <Label>符数</Label>
                      <div className="flex flex-wrap gap-1.5">
                        {FU_OPTIONS.map((f) => (
                          <button
                            key={f}
                            type="button"
                            onClick={() => setManual({ ...manual, fu: f })}
                            className={cn(
                              "min-w-12 rounded-lg border px-2 py-1.5 text-sm tabular-nums",
                              manual.fu === f ? "border-primary bg-primary text-primary-foreground" : "hover:bg-accent",
                            )}
                          >
                            {f}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  <div className="space-y-1.5">
                    <Label>役满</Label>
                    <div className="flex flex-wrap gap-1.5">
                      {[0, 1, 2, 3, 4].map((y) => (
                        <button
                          key={y}
                          type="button"
                          onClick={() => setManual({ ...manual, yakuman: y })}
                          className={cn(
                            "rounded-lg border px-3 py-1.5 text-sm",
                            manual.yakuman === y ? "border-primary bg-primary text-primary-foreground" : "hover:bg-accent",
                          )}
                        >
                          {y === 0 ? "非役满" : y === 1 ? "役满" : `${y}倍`}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="rounded-lg bg-muted p-3 text-sm">
                    {manualLabel(manual)}
                    {manualPoints.limit ? ` ${manualPoints.limit}` : ""} · 基本点 {manualPoints.base}
                    {winner === state.dealer ? " · 庄家" : " · 闲家"}
                  </div>
                </div>
              )}

              {paoEligible && (
                <div className="space-y-1.5 rounded-lg border border-amber-300 bg-amber-50 p-3">
                  <div className="text-sm font-medium text-amber-900">包牌（可选）</div>
                  <p className="text-xs text-amber-800">大三元、大四喜或四杠子由他人喂牌完成时，选择责任者。</p>
                  <SeatToggles
                    players={players}
                    dealer={state.dealer}
                    selected={pao}
                    onChange={setPao}
                    multiple={false}
                    disabled={[winner]}
                    tone="amber"
                  />
                </div>
              )}
            </div>

            <div className="shrink-0 space-y-2 border-t bg-background p-4">
              {method === "tiles" && <ScoreResultCompact outcome={outcome} tsumo={ctx.tsumo} />}
              {winnerRiichi && (
                <p className="text-xs text-amber-800">和了者已立直，将计入立直和 1000 点立直棒。</p>
              )}
              {preview && <DeltaPreview players={players} deltas={preview} />}
              <DialogFooter className="mx-0 mb-0 rounded-none border-0 bg-transparent p-0">
                <Button
                  variant="outline"
                  onClick={() => {
                    if (current === 0) setStep("who");
                    else {
                      const prev = current - 1;
                      setRecords(records.slice(0, prev));
                      beginScore(prev, winners[prev]);
                    }
                  }}
                >
                  <ArrowLeft />
                  上一步
                </Button>
                <Button disabled={!record || saving} onClick={() => void acceptRecord()}>
                  {saving && <Loader2 className="animate-spin" />}
                  {current + 1 < winners.length ? "下一家和了" : "确认记分"}
                </Button>
              </DialogFooter>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
