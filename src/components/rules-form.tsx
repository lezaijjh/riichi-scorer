"use client";

import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type { Rules } from "@/lib/mahjong/types";

const ITEMS: { key: keyof Rules; label: string; hint: string; sanmaOnly?: boolean }[] = [
  { key: "kuitan", label: "食断", hint: "副露后仍可算断幺九" },
  { key: "akaDora", label: "赤宝牌", hint: "每门一张赤五，各计 1 番宝牌" },
  { key: "kiriageMangan", label: "切上满贯", hint: "4番30符、3番60符按满贯计" },
  { key: "kazoeYakuman", label: "累计役满", hint: "13 番以上按役满计，否则为三倍满" },
  { key: "doubleYakuman", label: "双倍役满", hint: "国士十三面、四暗刻单骑、纯正九莲、大四喜" },
  { key: "multipleYakuman", label: "役满复合", hint: "多个役满可以叠加" },
  { key: "sanmaTsumoLoss", label: "自摸损", hint: "三麻自摸时北家那份不付（关闭则两家折半分担）", sanmaOnly: true },
];

export function RulesForm({
  value,
  onChange,
  playerCount,
}: {
  value: Rules;
  onChange: (r: Rules) => void;
  playerCount: 3 | 4;
}) {
  return (
    <div className="divide-y rounded-xl border bg-card">
      {ITEMS.filter((i) => !i.sanmaOnly || playerCount === 3).map((item) => (
        <div key={item.key} className="flex items-center justify-between gap-4 px-4 py-3">
          <div>
            <Label htmlFor={`rule-${item.key}`} className="text-sm font-medium">
              {item.label}
            </Label>
            <p className="text-xs text-muted-foreground">{item.hint}</p>
          </div>
          <Switch
            id={`rule-${item.key}`}
            checked={value[item.key]}
            onCheckedChange={(checked) => onChange({ ...value, [item.key]: checked })}
          />
        </div>
      ))}
    </div>
  );
}
