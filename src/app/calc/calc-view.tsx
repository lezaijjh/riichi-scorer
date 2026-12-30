"use client";

import { Settings2 } from "lucide-react";
import { useEffect, useState } from "react";
import { AppHeader } from "@/components/app-header";
import { Calculator, useScore } from "@/components/calculator";
import { DEFAULT_CONTEXT, type ContextDraft } from "@/components/context-form";
import { EMPTY_DRAFT, type HandDraft } from "@/components/hand-editor";
import { RulesForm } from "@/components/rules-form";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { DEFAULT_RULES, type Rules } from "@/lib/mahjong/types";
import { preloadDetector } from "@/lib/vision/detector";
import { cn } from "@/lib/utils";

export function CalcView() {
  const [draft, setDraft] = useState<HandDraft>(EMPTY_DRAFT);
  const [ctx, setCtx] = useState<ContextDraft>(DEFAULT_CONTEXT);
  const [rules, setRules] = useState<Rules>(DEFAULT_RULES);
  const outcome = useScore(draft, ctx, rules);

  useEffect(() => {
    preloadDetector();
  }, []);

  function setPlayers(playerCount: 3 | 4) {
    setCtx({
      ...ctx,
      playerCount,
      kita: playerCount === 3 ? ctx.kita : 0,
      seatWind: playerCount === 3 && ctx.seatWind === 4 ? 1 : ctx.seatWind,
    });
  }

  return (
    <>
      <AppHeader
        title="单局算番"
        right={
          <Sheet>
            <SheetTrigger render={<Button variant="outline" size="sm" />}>
              <Settings2 />
              规则
            </SheetTrigger>
            <SheetContent className="overflow-y-auto">
              <SheetHeader>
                <SheetTitle>规则设置</SheetTitle>
                <SheetDescription>只影响本页的计算结果。</SheetDescription>
              </SheetHeader>
              <div className="space-y-4 px-4 pb-6">
                <div className="grid grid-cols-2 gap-2">
                  {([4, 3] as const).map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setPlayers(n)}
                      className={cn(
                        "rounded-lg border px-3 py-2 text-sm",
                        ctx.playerCount === n ? "border-primary bg-primary text-primary-foreground" : "hover:bg-accent",
                      )}
                    >
                      {n === 4 ? "四人麻将" : "三人麻将"}
                    </button>
                  ))}
                </div>
                <RulesForm value={rules} onChange={setRules} playerCount={ctx.playerCount} />
              </div>
            </SheetContent>
          </Sheet>
        }
      />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 pb-32 lg:pb-6">
        <Calculator
          draft={draft}
          onDraftChange={setDraft}
          ctx={ctx}
          onCtxChange={setCtx}
          rules={rules}
          outcome={outcome}
        />
      </main>
    </>
  );
}
