"use client";

import { Minus, Plus } from "lucide-react";
import type { WinContext, Wind } from "@/lib/mahjong/types";
import { cn } from "@/lib/utils";

export type ContextDraft = Omit<WinContext, "doraIndicators" | "uraDoraIndicators">;

export const DEFAULT_CONTEXT: ContextDraft = {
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
  kita: 0,
  honba: 0,
  riichiSticks: 0,
  playerCount: 4,
};

const WINDS: { v: Wind; label: string }[] = [
  { v: 1, label: "东" },
  { v: 2, label: "南" },
  { v: 3, label: "西" },
  { v: 4, label: "北" },
];

function Chip({
  active,
  disabled,
  onClick,
  children,
}: {
  active: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "rounded-lg border px-3 py-1.5 text-sm transition disabled:cursor-not-allowed disabled:opacity-40",
        active ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-accent",
      )}
    >
      {children}
    </button>
  );
}

function Stepper({
  label,
  value,
  onChange,
  max = 20,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  max?: number;
}) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-lg border bg-background px-3 py-1.5">
      <span className="text-sm">{label}</span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label={`减少${label}`}
          className="rounded-md p-1 hover:bg-accent disabled:opacity-30"
          disabled={value <= 0}
          onClick={() => onChange(Math.max(0, value - 1))}
        >
          <Minus className="size-4" />
        </button>
        <span className="w-5 text-center tabular-nums">{value}</span>
        <button
          type="button"
          aria-label={`增加${label}`}
          className="rounded-md p-1 hover:bg-accent disabled:opacity-30"
          disabled={value >= max}
          onClick={() => onChange(Math.min(max, value + 1))}
        >
          <Plus className="size-4" />
        </button>
      </div>
    </div>
  );
}

export function ContextForm({
  value,
  onChange,
  lockSeats = false,
  lockTable = false,
  hideRiichi = false,
}: {
  value: ContextDraft;
  onChange: (next: ContextDraft) => void;
  /** Winds come from the game state. */
  lockSeats?: boolean;
  /** Honba / riichi sticks come from the game state. */
  lockTable?: boolean;
  /** Riichi is chosen elsewhere (game: riichi declarations). */
  hideRiichi?: boolean;
}) {
  const set = (patch: Partial<ContextDraft>) => onChange({ ...value, ...patch });
  const dealer = value.seatWind === 1;
  const riichiState = value.doubleRiichi ? "double" : value.riichi ? "riichi" : "none";

  function setTsumo(tsumo: boolean) {
    set({
      tsumo,
      haitei: tsumo && value.haitei,
      rinshan: tsumo && value.rinshan,
      tenhou: tsumo && value.tenhou,
      chiihou: tsumo && value.chiihou,
      houtei: !tsumo && value.houtei,
      chankan: !tsumo && value.chankan,
    });
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2">
        <Chip active={!value.tsumo} onClick={() => setTsumo(false)}>
          荣和
        </Chip>
        <Chip active={value.tsumo} onClick={() => setTsumo(true)}>
          自摸
        </Chip>
      </div>

      {!hideRiichi && (
        <div className="space-y-1.5">
          <div className="text-xs font-medium text-muted-foreground">立直</div>
          <div className="flex flex-wrap gap-1.5">
            <Chip active={riichiState === "none"} onClick={() => set({ riichi: false, doubleRiichi: false, ippatsu: false })}>
              未立直
            </Chip>
            <Chip active={riichiState === "riichi"} onClick={() => set({ riichi: true, doubleRiichi: false })}>
              立直
            </Chip>
            <Chip active={riichiState === "double"} onClick={() => set({ riichi: true, doubleRiichi: true })}>
              两立直
            </Chip>
            <Chip
              active={value.ippatsu}
              disabled={riichiState === "none"}
              onClick={() => set({ ippatsu: !value.ippatsu })}
            >
              一发
            </Chip>
          </div>
        </div>
      )}
      {hideRiichi && value.riichi && (
        <div className="flex flex-wrap gap-1.5">
          <Chip active={value.doubleRiichi} onClick={() => set({ doubleRiichi: !value.doubleRiichi })}>
            两立直
          </Chip>
          <Chip active={value.ippatsu} onClick={() => set({ ippatsu: !value.ippatsu })}>
            一发
          </Chip>
        </div>
      )}

      <div className="space-y-1.5">
        <div className="text-xs font-medium text-muted-foreground">特殊和了</div>
        <div className="flex flex-wrap gap-1.5">
          {value.tsumo ? (
            <>
              <Chip active={value.haitei} onClick={() => set({ haitei: !value.haitei, rinshan: false })}>
                海底摸月
              </Chip>
              <Chip active={value.rinshan} onClick={() => set({ rinshan: !value.rinshan, haitei: false })}>
                岭上开花
              </Chip>
              {dealer ? (
                <Chip active={value.tenhou} onClick={() => set({ tenhou: !value.tenhou, chiihou: false })}>
                  天和
                </Chip>
              ) : (
                <Chip active={value.chiihou} onClick={() => set({ chiihou: !value.chiihou, tenhou: false })}>
                  地和
                </Chip>
              )}
            </>
          ) : (
            <>
              <Chip active={value.houtei} onClick={() => set({ houtei: !value.houtei, chankan: false })}>
                河底捞鱼
              </Chip>
              <Chip active={value.chankan} onClick={() => set({ chankan: !value.chankan, houtei: false })}>
                抢杠
              </Chip>
            </>
          )}
        </div>
      </div>

      {!lockSeats && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <div className="text-xs font-medium text-muted-foreground">场风</div>
            <div className="flex gap-1.5">
              {WINDS.slice(0, value.playerCount === 3 ? 3 : 4).map((w) => (
                <Chip key={w.v} active={value.roundWind === w.v} onClick={() => set({ roundWind: w.v })}>
                  {w.label}
                </Chip>
              ))}
            </div>
          </div>
          <div className="space-y-1.5">
            <div className="text-xs font-medium text-muted-foreground">自风{dealer && "（庄家）"}</div>
            <div className="flex gap-1.5">
              {WINDS.slice(0, value.playerCount).map((w) => (
                <Chip
                  key={w.v}
                  active={value.seatWind === w.v}
                  onClick={() => set({ seatWind: w.v, tenhou: false, chiihou: false })}
                >
                  {w.label}
                </Chip>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {!lockTable && (
          <>
            <Stepper label="本场" value={value.honba} onChange={(honba) => set({ honba })} />
            <Stepper label="场供立直棒" value={value.riichiSticks} onChange={(riichiSticks) => set({ riichiSticks })} />
          </>
        )}
        {value.playerCount === 3 && (
          <Stepper label="拔北" value={value.kita} max={4} onChange={(kita) => set({ kita })} />
        )}
      </div>
    </div>
  );
}
