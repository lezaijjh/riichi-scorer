"use client";

import { Loader2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { previewDeltas } from "@/lib/game/engine";
import type { GameAction, GameState } from "@/lib/game/types";
import { cn } from "@/lib/utils";
import { DeltaPreview, SeatToggles } from "./seat-toggle";

type Submit = (action: GameAction) => Promise<boolean>;

const ABORT_REASONS: { id: Extract<GameAction, { type: "abortive" }>["reason"]; label: string }[] = [
  { id: "kyuushu", label: "九种九牌" },
  { id: "suufon", label: "四风连打" },
  { id: "suucha", label: "四家立直" },
  { id: "suukan", label: "四杠散了" },
  { id: "sanchahou", label: "三家和了" },
  { id: "other", label: "其他" },
];

export function DrawDialog({
  open,
  onOpenChange,
  state,
  saving,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  state: GameState;
  saving: boolean;
  onSubmit: Submit;
}) {
  const [tenpai, setTenpai] = useState<number[]>([]);
  const [riichi, setRiichi] = useState<number[]>([]);
  const [nagashi, setNagashi] = useState<number[]>([]);
  const action: GameAction = { type: "draw", tenpai, riichi, nagashi };
  const deltas = previewDeltas(state, action);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>流局</DialogTitle>
          <DialogDescription>
            {state.config.playerCount === 4 ? "不听的人共付 3000 点给听牌的人" : "不听的人共付 2000 点给听牌的人"}
            ；庄家听牌则连庄。
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <div className="text-xs font-medium text-muted-foreground">听牌</div>
            <SeatToggles players={state.players} dealer={state.dealer} selected={tenpai} onChange={setTenpai} />
          </div>
          <div className="space-y-1.5">
            <div className="text-xs font-medium text-muted-foreground">本局立直</div>
            <SeatToggles players={state.players} dealer={state.dealer} selected={riichi} onChange={setRiichi} tone="amber" />
          </div>
          <div className="space-y-1.5">
            <div className="text-xs font-medium text-muted-foreground">流局满贯（可选）</div>
            <SeatToggles players={state.players} dealer={state.dealer} selected={nagashi} onChange={setNagashi} tone="amber" />
          </div>
          <DeltaPreview players={state.players} deltas={deltas} />
        </div>
        <DialogFooter>
          <Button
            className="w-full sm:w-auto"
            disabled={saving}
            onClick={async () => {
              if (await onSubmit(action)) {
                onOpenChange(false);
                setTenpai([]);
                setRiichi([]);
                setNagashi([]);
              }
            }}
          >
            {saving && <Loader2 className="animate-spin" />}
            确认流局
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function AbortDialog({
  open,
  onOpenChange,
  state,
  saving,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  state: GameState;
  saving: boolean;
  onSubmit: Submit;
}) {
  const [reason, setReason] = useState<(typeof ABORT_REASONS)[number]["id"]>("kyuushu");
  const [riichi, setRiichi] = useState<number[]>([]);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>途中流局</DialogTitle>
          <DialogDescription>本局作废，庄家连庄，本场 +1。</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {ABORT_REASONS.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setReason(r.id)}
                className={cn(
                  "rounded-lg border px-3 py-1.5 text-sm",
                  reason === r.id ? "border-primary bg-primary text-primary-foreground" : "hover:bg-accent",
                )}
              >
                {r.label}
              </button>
            ))}
          </div>
          <div className="space-y-1.5">
            <div className="text-xs font-medium text-muted-foreground">本局立直（立直棒仍留在场上）</div>
            <SeatToggles players={state.players} dealer={state.dealer} selected={riichi} onChange={setRiichi} tone="amber" />
          </div>
        </div>
        <DialogFooter>
          <Button
            className="w-full sm:w-auto"
            disabled={saving}
            onClick={async () => {
              if (await onSubmit({ type: "abortive", reason, riichi })) onOpenChange(false);
            }}
          >
            {saving && <Loader2 className="animate-spin" />}
            确认
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function AdjustDialog({
  open,
  onOpenChange,
  state,
  saving,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  state: GameState;
  saving: boolean;
  onSubmit: Submit;
}) {
  const [values, setValues] = useState<string[]>(state.players.map(() => "0"));
  const [note, setNote] = useState("");
  const deltas = values.map((v) => Math.trunc(Number(v) || 0));
  const sum = deltas.reduce((a, b) => a + b, 0);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>手动调整点数</DialogTitle>
          <DialogDescription>用于纠正记错或特殊约定，不改变局数。正数加分，负数扣分。</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          {state.players.map((p, i) => (
            <div key={i} className="flex items-center gap-3">
              <span className="w-20 truncate text-sm">{p}</span>
              <Input
                type="number"
                inputMode="numeric"
                step={100}
                value={values[i]}
                onChange={(e) => setValues(values.map((v, k) => (k === i ? e.target.value : v)))}
                aria-label={`${p} 点数变化`}
              />
            </div>
          ))}
          <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="备注（可选）" maxLength={100} />
          {sum !== 0 && <p className="text-xs text-amber-700">合计 {sum > 0 ? "+" : ""}{sum}，点数不守恒，请确认。</p>}
        </div>
        <DialogFooter>
          <Button
            className="w-full sm:w-auto"
            disabled={saving || deltas.every((d) => d === 0)}
            onClick={async () => {
              if (await onSubmit({ type: "adjust", deltas, note: note.trim() || undefined })) {
                onOpenChange(false);
                setValues(state.players.map(() => "0"));
                setNote("");
              }
            }}
          >
            {saving && <Loader2 className="animate-spin" />}
            保存调整
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
