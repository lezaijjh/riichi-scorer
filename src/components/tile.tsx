import { cn } from "@/lib/utils";
import { tileLabel } from "@/lib/mahjong/tiles";
import type { Tile as TileId } from "@/lib/mahjong/types";

const SIZES = {
  xs: "w-6",
  sm: "w-7 sm:w-8",
  md: "w-9 sm:w-10",
  lg: "w-11 sm:w-12",
} as const;

export type TileSize = keyof typeof SIZES;

export function Tile({
  tile,
  size = "md",
  highlight = false,
  faceDown = false,
  dim = false,
  className,
}: {
  tile: TileId;
  size?: TileSize;
  highlight?: boolean;
  faceDown?: boolean;
  dim?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "relative inline-block aspect-[3/4] shrink-0 overflow-hidden rounded-[18%/14%] border select-none",
        faceDown
          ? "border-emerald-900 bg-emerald-700 shadow-[0_2px_0_0_#064e3b]"
          : "border-stone-300 bg-[#fdfbf4] shadow-[0_2px_0_0_#d6d0bf]",
        highlight && "ring-2 ring-amber-400 ring-offset-1 ring-offset-background",
        dim && "opacity-35",
        SIZES[size],
        className,
      )}
      title={faceDown ? "背面" : tileLabel(tile)}
    >
      {!faceDown && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/tiles/${tile}.svg`}
          alt={tileLabel(tile)}
          draggable={false}
          className="pointer-events-none absolute inset-[7%] h-[86%] w-[86%] object-contain"
        />
      )}
    </span>
  );
}
