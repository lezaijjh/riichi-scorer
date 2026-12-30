"use client";

import { AlertCircle, ChevronDown } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { LimitName, ScoreOutcome, Tile as TileId } from "@/lib/mahjong/types";
import { parseTiles } from "@/lib/mahjong/tiles";
import { Tile } from "./tile";

export const LIMIT_LABEL: Record<Exclude<LimitName, null>, string> = {
  mangan: "满贯",
  haneman: "跳满",
  baiman: "倍满",
  sanbaiman: "三倍满",
  yakuman: "役满",
  "kazoe-yakuman": "累计役满",
};

const fmt = (n: number) => n.toLocaleString("en-US");

export function paymentText(outcome: Extract<ScoreOutcome, { ok: true }>, tsumo: boolean): string {
  const p = outcome.payment;
  if (!tsumo) return fmt(p.ron ?? 0);
  if (p.tsumoAll != null) return `${fmt(p.tsumoAll)} 全家`;
  return `${fmt(p.tsumoNonDealer ?? 0)} / ${fmt(p.tsumoDealer ?? 0)}`;
}

function safeTiles(group: string): TileId[] {
  try {
    return parseTiles(group);
  } catch {
    return [];
  }
}

export function ScoreResultView({
  outcome,
  tsumo,
  empty,
}: {
  outcome: ScoreOutcome | null;
  tsumo: boolean;
  empty?: boolean;
}) {
  if (empty || !outcome) {
    return (
      <div className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
        拍照或选好 14 张牌后，这里会自动显示役种、番符和点数。
      </div>
    );
  }
  if (!outcome.ok) {
    return (
      <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
        <AlertCircle className="mt-0.5 size-4 shrink-0" />
        <span>{outcome.message}</span>
      </div>
    );
  }

  const r = outcome;
  const yakuman = r.yakumanMultiplier > 0;
  const headline = yakuman
    ? r.yakumanMultiplier > 1
      ? `${r.yakumanMultiplier}倍役满`
      : "役满"
    : r.limit
      ? `${r.han}番 ${LIMIT_LABEL[r.limit]}`
      : `${r.han}番 ${r.fu}符`;
  const doraItems = [
    { label: "宝牌", n: r.dora.dora },
    { label: "里宝牌", n: r.dora.ura },
    { label: "赤宝牌", n: r.dora.aka },
    { label: "拔北", n: r.dora.kita },
  ].filter((d) => d.n > 0);

  return (
    <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
      <div className="bg-gradient-to-br from-emerald-800 to-emerald-950 px-5 py-4 text-emerald-50">
        <div className="flex items-baseline justify-between gap-3">
          <div className="text-lg font-semibold">{headline}</div>
          <Badge variant="secondary" className="bg-emerald-50/15 text-emerald-50">
            {r.isDealer ? "庄家" : "闲家"} · {tsumo ? "自摸" : "荣和"}
          </Badge>
        </div>
        <div className="mt-1 text-4xl font-bold tracking-tight tabular-nums">{paymentText(r, tsumo)}</div>
        <div className="mt-1 text-sm text-emerald-100/80">
          合计收入 {fmt(r.payment.total)} 点（含本场与立直棒）
        </div>
      </div>

      <div className="space-y-4 p-4">
        <ul className="divide-y">
          {r.yaku.map((y) => (
            <li key={y.id} className="flex items-center justify-between py-1.5 text-sm">
              <span>{y.name}</span>
              <span className="tabular-nums text-muted-foreground">
                {y.yakuman ? (y.han >= 26 ? "双倍役满" : "役满") : `${y.han}番`}
              </span>
            </li>
          ))}
          {!yakuman &&
            doraItems.map((d) => (
              <li key={d.label} className="flex items-center justify-between py-1.5 text-sm">
                <span>{d.label}</span>
                <span className="tabular-nums text-muted-foreground">{d.n}番</span>
              </li>
            ))}
        </ul>

        {r.decomposition.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {r.decomposition.map((g, i) => (
              <span key={i} className="flex gap-0.5 rounded-md bg-muted p-1">
                {safeTiles(g).map((t, j) => (
                  <Tile key={j} tile={t} size="xs" />
                ))}
              </span>
            ))}
          </div>
        )}

        {!yakuman && r.fuBreakdown.length > 0 && (
          <details className="group rounded-lg bg-muted/60 px-3 py-2 text-sm">
            <summary className="flex cursor-pointer list-none items-center justify-between">
              <span>符数明细：{r.fu}符</span>
              <ChevronDown className="size-4 transition group-open:rotate-180" />
            </summary>
            <ul className="mt-2 space-y-1">
              {r.fuBreakdown.map((f, i) => (
                <li key={i} className="flex justify-between text-muted-foreground">
                  <span>{f.label}</span>
                  <span className="tabular-nums">{f.fu}</span>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </div>
  );
}
