"use client";

import { useMemo } from "react";
import { calculateScore } from "@/lib/mahjong";
import type { Rules, ScoreOutcome } from "@/lib/mahjong/types";
import { ContextForm, type ContextDraft } from "./context-form";
import { HandEditor, type HandDraft } from "./hand-editor";
import { ScoreResultBar, ScoreResultView } from "./score-result";

export function useScore(draft: HandDraft, ctx: ContextDraft, rules: Rules): ScoreOutcome | null {
  return useMemo(() => {
    const filled = draft.concealed.length + (draft.winTile ? 1 : 0) + draft.melds.length * 3;
    if (!draft.winTile || filled < 14) return null;
    try {
      return calculateScore(
        { concealed: draft.concealed, winTile: draft.winTile, melds: draft.melds },
        {
          ...ctx,
          doraIndicators: draft.dora,
          uraDoraIndicators: ctx.riichi ? draft.ura : [],
        },
        rules,
      );
    } catch (error) {
      console.error(error);
      return { ok: false, code: "internal", message: "计算出错，请检查牌面" };
    }
  }, [draft, ctx, rules]);
}

export function Calculator({
  draft,
  onDraftChange,
  ctx,
  onCtxChange,
  rules,
  outcome,
  lockSeats,
  lockTable,
  hideRiichi,
  footer,
  mobileBar = "page",
}: {
  draft: HandDraft;
  onDraftChange: (d: HandDraft) => void;
  ctx: ContextDraft;
  onCtxChange: (c: ContextDraft) => void;
  rules: Rules;
  outcome: ScoreOutcome | null;
  lockSeats?: boolean;
  lockTable?: boolean;
  hideRiichi?: boolean;
  footer?: React.ReactNode;
  /** "page" pins a result bar on small screens; "none" leaves that to the parent (dialogs). */
  mobileBar?: "page" | "none";
}) {
  return (
    <>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-6">
          <HandEditor
            value={draft}
            onChange={onDraftChange}
            playerCount={ctx.playerCount}
            akaDora={rules.akaDora}
            showUra={ctx.riichi}
          />
          <div className="rounded-xl border bg-card p-4">
            <h3 className="mb-3 text-sm font-semibold">和了状况</h3>
            <ContextForm
              value={ctx}
              onChange={onCtxChange}
              lockSeats={lockSeats}
              lockTable={lockTable}
              hideRiichi={hideRiichi}
            />
          </div>
        </div>
        <div className="hidden space-y-3 lg:sticky lg:top-4 lg:block lg:self-start">
          <ScoreResultView outcome={outcome} tsumo={ctx.tsumo} />
          {footer}
        </div>
      </div>
      {mobileBar === "page" && outcome && <ScoreResultBar outcome={outcome} tsumo={ctx.tsumo} />}
    </>
  );
}
