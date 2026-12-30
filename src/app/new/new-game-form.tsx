"use client";

import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { RulesForm } from "@/components/rules-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { defaultConfig } from "@/lib/game/engine";
import type { GameConfig } from "@/lib/game/types";
import { rememberRoom, setMySeat } from "@/lib/local";
import { cn } from "@/lib/utils";

const UMA_PRESETS: Record<3 | 4, { label: string; uma: number[] }[]> = {
  4: [
    { label: "5-10", uma: [10, 5, -5, -10] },
    { label: "10-20", uma: [20, 10, -10, -20] },
    { label: "10-30", uma: [30, 10, -10, -30] },
    { label: "无马", uma: [0, 0, 0, 0] },
  ],
  3: [
    { label: "0-15", uma: [15, 0, -15] },
    { label: "0-20", uma: [20, 0, -20] },
    { label: "0-30", uma: [30, 0, -30] },
    { label: "无马", uma: [0, 0, 0] },
  ],
};

const SEAT_NAMES = ["东", "南", "西", "北"];

function Segmented<T extends string | number>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          onClick={() => onChange(o.value)}
          className={cn(
            "rounded-lg border px-3 py-2 text-sm transition",
            value === o.value ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-accent",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function NewGameForm() {
  const router = useRouter();
  const [config, setConfig] = useState<GameConfig>(defaultConfig(4));
  const [names, setNames] = useState<string[]>(["", "", "", ""]);
  const [mySeat, setSeat] = useState<number | null>(0);
  const [submitting, setSubmitting] = useState(false);
  const n = config.playerCount;

  function setPlayers(count: 3 | 4) {
    const base = defaultConfig(count);
    setConfig({ ...base, length: config.length, rules: { ...config.rules } });
    if (mySeat !== null && mySeat >= count) setSeat(0);
  }

  const umaKey = config.uma.join(",");

  async function submit() {
    const players = names.slice(0, n).map((x, i) => x.trim() || `${SEAT_NAMES[i]}家`);
    if (new Set(players).size !== players.length) {
      toast.warning("玩家名字不能重复");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/rooms", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ config, players }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "创建失败");
      rememberRoom({ code: body.code, players, playerCount: n });
      setMySeat(body.code, mySeat);
      router.push(`/room/${body.code}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "创建失败");
      setSubmitting(false);
    }
  }

  return (
    <form
      className="space-y-8"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <section className="space-y-3">
        <h2 className="font-semibold">人数与长度</h2>
        <Segmented
          value={n}
          onChange={(v) => setPlayers(v)}
          options={[
            { value: 4, label: "四人麻将" },
            { value: 3, label: "三人麻将" },
          ]}
        />
        <Segmented
          value={config.length}
          onChange={(length) => setConfig({ ...config, length })}
          options={[
            { value: "hanchan", label: "半庄战（东南）" },
            { value: "tonpuu", label: "东风战" },
          ]}
        />
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="font-semibold">玩家</h2>
          <p className="text-sm text-muted-foreground">按起家（东一局庄家）开始的座位顺序填写。点“我”标记你自己，算番时会自动带入你的自风。</p>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          {Array.from({ length: n }).map((_, i) => (
            <div key={i} className="flex items-center gap-2">
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-secondary font-medium text-secondary-foreground">
                {SEAT_NAMES[i]}
              </span>
              <Input
                value={names[i]}
                maxLength={16}
                placeholder={`${SEAT_NAMES[i]}家`}
                onChange={(e) => setNames(names.map((x, k) => (k === i ? e.target.value : x)))}
                aria-label={`${SEAT_NAMES[i]}家名字`}
                className="h-9"
              />
              <button
                type="button"
                onClick={() => setSeat(mySeat === i ? null : i)}
                className={cn(
                  "shrink-0 rounded-lg border px-2.5 py-1.5 text-xs transition",
                  mySeat === i ? "border-amber-400 bg-amber-50 text-amber-800" : "text-muted-foreground hover:bg-accent",
                )}
              >
                我
              </button>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="font-semibold">点数与顺位马</h2>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="start">起始点数</Label>
            <Input
              id="start"
              type="number"
              inputMode="numeric"
              step={1000}
              value={config.startPoints}
              onChange={(e) => setConfig({ ...config, startPoints: Number(e.target.value) || 0 })}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="return">返点（原点）</Label>
            <Input
              id="return"
              type="number"
              inputMode="numeric"
              step={1000}
              value={config.returnPoints}
              onChange={(e) => setConfig({ ...config, returnPoints: Number(e.target.value) || 0 })}
            />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label>顺位马</Label>
          <Segmented
            value={umaKey}
            onChange={(key) => setConfig({ ...config, uma: key.split(",").map(Number) })}
            options={UMA_PRESETS[n].map((p) => ({ value: p.uma.join(","), label: p.label }))}
          />
        </div>
        <p className="text-xs text-muted-foreground">
          终局分 =（点数 − 返点）÷ 1000 + 马点，一位另得（返点 − 起始点数）× {n} ÷ 1000 的头名奖励。
        </p>
        <div className="divide-y rounded-xl border bg-card">
          <div className="flex items-center justify-between gap-4 px-4 py-3">
            <div>
              <Label htmlFor="tobi">击飞</Label>
              <p className="text-xs text-muted-foreground">有人点数低于 0 时立即终局</p>
            </div>
            <Switch id="tobi" checked={config.tobi} onCheckedChange={(tobi) => setConfig({ ...config, tobi })} />
          </div>
          <div className="flex items-center justify-between gap-4 px-4 py-3">
            <div>
              <Label htmlFor="leftover">剩余立直棒归一位</Label>
              <p className="text-xs text-muted-foreground">终局时场上没人拿走的立直棒交给第一名</p>
            </div>
            <Switch
              id="leftover"
              checked={config.leftoverToTop}
              onCheckedChange={(leftoverToTop) => setConfig({ ...config, leftoverToTop })}
            />
          </div>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="font-semibold">规则</h2>
        <RulesForm value={config.rules} onChange={(rules) => setConfig({ ...config, rules })} playerCount={n} />
      </section>

      <div className="sticky bottom-0 -mx-4 border-t bg-background/90 px-4 py-3 backdrop-blur">
        <Button type="submit" size="lg" className="w-full" disabled={submitting}>
          {submitting && <Loader2 className="animate-spin" />}
          开始对局
        </Button>
      </div>
    </form>
  );
}
