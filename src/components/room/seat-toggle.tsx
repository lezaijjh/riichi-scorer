"use client";

import { WIND_NAMES, seatWind } from "@/lib/game/engine";
import { cn } from "@/lib/utils";

export function SeatToggles({
  players,
  dealer,
  selected,
  onChange,
  multiple = true,
  disabled = [],
  tone = "primary",
}: {
  players: string[];
  dealer: number;
  selected: number[];
  onChange: (seats: number[]) => void;
  multiple?: boolean;
  disabled?: number[];
  tone?: "primary" | "amber" | "rose";
}) {
  const n = players.length;
  const activeClass = {
    primary: "border-primary bg-primary text-primary-foreground",
    amber: "border-amber-500 bg-amber-400 text-amber-950",
    rose: "border-rose-500 bg-rose-500 text-white",
  }[tone];
  return (
    <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
      {players.map((name, seat) => {
        const on = selected.includes(seat);
        const off = disabled.includes(seat);
        return (
          <button
            key={seat}
            type="button"
            disabled={off}
            aria-pressed={on}
            onClick={() => {
              if (multiple) onChange(on ? selected.filter((s) => s !== seat) : [...selected, seat]);
              else onChange(on ? [] : [seat]);
            }}
            className={cn(
              "flex min-w-0 flex-col items-center rounded-lg border px-1 py-2 text-sm transition disabled:cursor-not-allowed disabled:opacity-35",
              on ? activeClass : "bg-background hover:bg-accent",
            )}
          >
            <span className="text-[11px] opacity-75">{WIND_NAMES[seatWind(seat, dealer, n) - 1]}家</span>
            <span className="w-full truncate text-center font-medium">{name}</span>
          </button>
        );
      })}
    </div>
  );
}

export function DeltaPreview({ players, deltas }: { players: string[]; deltas: number[] }) {
  return (
    <div className="grid gap-1.5 rounded-lg bg-muted/60 p-3 text-sm" style={{ gridTemplateColumns: `repeat(${players.length}, minmax(0, 1fr))` }}>
      {players.map((p, i) => (
        <div key={i} className="min-w-0 text-center">
          <div className="truncate text-xs text-muted-foreground">{p}</div>
          <div
            className={cn(
              "font-semibold tabular-nums",
              deltas[i] > 0 && "text-emerald-700",
              deltas[i] < 0 && "text-rose-600",
            )}
          >
            {deltas[i] > 0 ? "+" : ""}
            {deltas[i].toLocaleString("en-US")}
          </div>
        </div>
      ))}
    </div>
  );
}
