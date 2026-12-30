"use client";

import {
  Flag,
  History,
  Loader2,
  MoreHorizontal,
  Pencil,
  Scale,
  Trash2,
  Trophy,
  WifiOff,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { AppHeader } from "@/components/app-header";
import { AdjustDialog, AbortDialog, DrawDialog } from "@/components/room/round-dialogs";
import { RoomShare } from "@/components/room/room-share";
import { WinDialog } from "@/components/room/win-dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { replay, roundLabel, seatWind, WIND_NAMES } from "@/lib/game/engine";
import type { GameAction, GameState, WinRecord } from "@/lib/game/types";
import { getMySeat, rememberRoom, setMySeat } from "@/lib/local";
import { useRoom } from "@/lib/use-room";
import { cn } from "@/lib/utils";

const fmt = (n: number) => n.toLocaleString("en-US");

export function RoomView({ code }: { code: string }) {
  const { room, status, saving, online, mutate } = useRoom(code);
  const state = useMemo(() => (room ? replay(room.data) : null), [room]);
  const [mySeat, setSeat] = useState<number | null>(null);
  const [winOpen, setWinOpen] = useState(false);
  const [drawOpen, setDrawOpen] = useState(false);
  const [abortOpen, setAbortOpen] = useState(false);
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [endOpen, setEndOpen] = useState(false);
  const [deleteIndex, setDeleteIndex] = useState<number | null>(null);
  const [renameOpen, setRenameOpen] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSeat(getMySeat(code));
  }, [code]);

  useEffect(() => {
    if (!room) return;
    rememberRoom({ code: room.code, players: room.data.players, playerCount: room.data.config.playerCount });
  }, [room]);

  async function submit(action: GameAction) {
    return mutate({ op: "push", action });
  }

  if (status === "loading") {
    return (
      <Centered>
        <Loader2 className="size-6 animate-spin text-muted-foreground" />
        <p>正在进入房间 {code}…</p>
      </Centered>
    );
  }
  if (status === "not-found") {
    return (
      <Centered>
        <p className="text-lg font-medium">找不到房间 {code}</p>
        <p className="text-sm text-muted-foreground">请确认房间码是否正确。</p>
        <Link href="/" className="text-sm text-primary underline-offset-4 hover:underline">
          返回首页
        </Link>
      </Centered>
    );
  }
  if (!room || !state) {
    return (
      <Centered>
        <p>暂时无法读取对局，请检查网络后重试。</p>
      </Centered>
    );
  }

  const n = state.config.playerCount;

  return (
    <>
      <AppHeader
        brand="static"
        title={<RoomShare code={code} />}
        right={
          <div className="flex items-center gap-1">
            {!online && (
              <span className="flex items-center gap-1 text-xs text-amber-700">
                <WifiOff className="size-3.5" />
                离线
              </span>
            )}
            <RoomMenu
              state={state}
              mySeat={mySeat}
              onSeat={(s) => {
                setSeat(s);
                setMySeat(code, s);
              }}
              onAdjust={() => setAdjustOpen(true)}
              onRename={() => setRenameOpen(true)}
              onEnd={() => setEndOpen(true)}
            />
          </div>
        }
      />

      <main className="mx-auto w-full max-w-3xl flex-1 space-y-5 px-4 py-5 pb-32">
        {state.finished && state.final ? (
          <FinalBoard state={state} />
        ) : (
          <section className="rounded-2xl bg-gradient-to-br from-emerald-800 to-emerald-950 p-5 text-emerald-50">
            <div className="flex items-end justify-between">
              <div>
                <div className="text-sm text-emerald-100/75">{state.config.length === "tonpuu" ? "东风战" : "半庄战"} · {n === 3 ? "三人" : "四人"}</div>
                <div className="text-3xl font-bold tracking-tight">{roundLabel(state.round)}</div>
              </div>
              <div className="text-right text-sm text-emerald-100/85">
                <div>供托 {state.pot} 根</div>
                <div>庄家 {state.players[state.dealer]}</div>
              </div>
            </div>
          </section>
        )}

        <section className="grid gap-2" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
          {state.players.map((name, seat) => {
            const wind = seatWind(seat, state.dealer, n);
            const rank = state.final?.find((f) => f.seat === seat)?.rank;
            return (
              <div
                key={seat}
                className={cn(
                  "rounded-xl border bg-card p-3 text-center",
                  !state.finished && wind === 1 && "border-amber-400 bg-amber-50/60",
                  mySeat === seat && "ring-2 ring-primary/40",
                )}
              >
                <div className="text-[11px] text-muted-foreground">
                  {state.finished && rank != null ? `${rank + 1} 位` : `自风 ${WIND_NAMES[wind - 1]}`}
                  {mySeat === seat && " · 我"}
                </div>
                <div className="truncate text-sm font-medium">{name}</div>
                <div className={cn("mt-1 text-lg font-bold tabular-nums sm:text-2xl", state.scores[seat] < 0 && "text-rose-600")}>
                  {fmt(state.scores[seat])}
                </div>
              </div>
            );
          })}
        </section>

        {!state.finished && mySeat === null && (
          <section className="rounded-xl border border-dashed p-4">
            <p className="text-sm font-medium">你是哪一位？</p>
            <p className="mb-2 text-xs text-muted-foreground">选好后，算番会自动带入你的自风。</p>
            <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
              {state.players.map((p, i) => (
                <button
                  key={i}
                  type="button"
                  className="truncate rounded-lg border px-2 py-2 text-sm hover:bg-accent"
                  onClick={() => {
                    setSeat(i);
                    setMySeat(code, i);
                  }}
                >
                  {p}
                </button>
              ))}
            </div>
          </section>
        )}

        <section>
          <h2 className="mb-2 flex items-center gap-1.5 text-sm font-semibold">
            <History className="size-4" />
            对局记录
          </h2>
          {state.log.length === 0 ? (
            <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
              还没有记录。第一局结束后点下方“和了”或“流局”。
            </p>
          ) : (
            <ol className="divide-y overflow-hidden rounded-xl border bg-card">
              {state.log
                .map((entry, index) => ({ entry, index }))
                .reverse()
                .map(({ entry, index }) => (
                  <li key={index} className="flex items-start gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <div className="text-xs text-muted-foreground">{roundLabel(entry.round)}</div>
                      <div className="text-sm font-medium">{entry.summary}</div>
                      {entry.action.type === "win" &&
                        entry.action.wins.map((w, i) => {
                          const line = namedYakuLine(w);
                          return line ? (
                            <div key={i} className="mt-0.5 text-xs text-muted-foreground">
                              {line}
                            </div>
                          ) : null;
                        })}
                      <div className="mt-1 flex flex-wrap gap-x-3 text-xs tabular-nums">
                        {entry.deltas.map((d, i) =>
                          d === 0 ? null : (
                            <span key={i} className={d > 0 ? "text-emerald-700" : "text-rose-600"}>
                              {state.players[i]} {d > 0 ? "+" : ""}
                              {fmt(d)}
                            </span>
                          ),
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label="删除这条记录"
                      className="rounded p-1.5 text-muted-foreground hover:bg-muted hover:text-destructive"
                      onClick={() => setDeleteIndex(index)}
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </li>
                ))}
            </ol>
          )}
        </section>
      </main>

      {!state.finished && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t bg-background/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur">
          <div className="mx-auto grid max-w-3xl grid-cols-[1fr_1fr_auto] gap-2">
            <Button size="lg" onClick={() => setWinOpen(true)}>
              <Trophy />
              和了
            </Button>
            <Button size="lg" variant="secondary" onClick={() => setDrawOpen(true)}>
              流局
            </Button>
            <Button size="lg" variant="outline" className="px-2 text-xs sm:px-3 sm:text-sm" onClick={() => setAbortOpen(true)}>
              途中流局
            </Button>
          </div>
        </div>
      )}

      <WinDialog open={winOpen} onOpenChange={setWinOpen} state={state} saving={saving} onSubmit={submit} />
      <DrawDialog open={drawOpen} onOpenChange={setDrawOpen} state={state} saving={saving} onSubmit={submit} />
      <AbortDialog open={abortOpen} onOpenChange={setAbortOpen} state={state} saving={saving} onSubmit={submit} />
      <AdjustDialog open={adjustOpen} onOpenChange={setAdjustOpen} state={state} saving={saving} onSubmit={submit} />
      <RenameDialog
        open={renameOpen}
        onOpenChange={setRenameOpen}
        players={state.players}
        saving={saving}
        onSave={async (players) => {
          const ok = await mutate({ op: "rename", players });
          if (ok) setRenameOpen(false);
          return ok;
        }}
      />

      <AlertDialog open={endOpen} onOpenChange={setEndOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>现在结束对局？</AlertDialogTitle>
            <AlertDialogDescription>将按当前点数结算顺位、马点和返点。之后仍可删除记录来恢复。</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>继续打</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                await submit({ type: "end" });
                setEndOpen(false);
              }}
            >
              结束并结算
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={deleteIndex !== null} onOpenChange={(o) => !o && setDeleteIndex(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>删除这条记录？</AlertDialogTitle>
            <AlertDialogDescription>之后的局数和点数会按剩余记录重新计算。</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                if (deleteIndex !== null) await mutate({ op: "remove", index: deleteIndex });
                setDeleteIndex(null);
              }}
            >
              删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <>
      <AppHeader />
      <main className="flex flex-1 flex-col items-center justify-center gap-2 px-4 text-center">{children}</main>
    </>
  );
}

function FinalBoard({ state }: { state: GameState }) {
  return (
    <section className="rounded-2xl bg-gradient-to-br from-stone-800 to-stone-950 p-5 text-stone-50">
      <div className="flex items-center gap-2 text-sm text-stone-300">
        <Flag className="size-4" />
        对局结束
      </div>
      <ol className="mt-3 space-y-2">
        {state.final!.map((f) => (
          <li key={f.seat} className="flex items-baseline gap-3">
            <span className={cn("w-10 text-sm", f.rank === 0 ? "font-semibold text-amber-300" : "text-stone-300")}>
              {f.rank + 1} 位
            </span>
            <span className="flex-1 truncate">{state.players[f.seat]}</span>
            <span className="text-sm text-stone-400 tabular-nums">{fmt(f.points)}</span>
            <span className="w-16 text-right text-lg font-semibold tabular-nums">
              {f.score > 0 ? "+" : ""}
              {f.score}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function namedYakuLine(w: WinRecord): string | null {
  const names = (w.yaku ?? []).filter(Boolean);
  if (names.length === 0) return null;
  const hand =
    w.yakuman > 0 ? (w.yakuman > 1 ? `${w.yakuman}倍役满` : "役满") : w.han >= 5 ? `${w.han}番` : `${w.han}番${w.fu}符`;
  if (names.length === 1 && names[0] === hand) return null;
  return names.join(" · ");
}

function RenameDialog({
  open,
  onOpenChange,
  players,
  saving,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  players: string[];
  saving: boolean;
  onSave: (players: string[]) => Promise<boolean>;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>修改玩家名字</DialogTitle>
          <DialogDescription>保存后会同步给已经打开这个房间的手机。</DialogDescription>
        </DialogHeader>
        {open && <RenameFields players={players} saving={saving} onSave={onSave} />}
      </DialogContent>
    </Dialog>
  );
}

function RenameFields({
  players,
  saving,
  onSave,
}: {
  players: string[];
  saving: boolean;
  onSave: (players: string[]) => Promise<boolean>;
}) {
  const [names, setNames] = useState(players);
  const trimmed = names.map((n) => n.trim());
  const valid = trimmed.every((n) => n.length >= 1 && n.length <= 16) && new Set(trimmed).size === trimmed.length;
  return (
    <>
      <div className="space-y-2">
        {names.map((name, i) => (
          <Input
            key={i}
            value={name}
            maxLength={16}
            onChange={(e) => setNames(names.map((x, k) => (k === i ? e.target.value : x)))}
            aria-label={`玩家 ${i + 1} 名字`}
          />
        ))}
        {!valid && <p className="text-xs text-amber-700">名字不能为空，也不能重复，最长 16 个字。</p>}
      </div>
      <DialogFooter>
        <Button disabled={!valid || saving} onClick={() => void onSave(trimmed)}>
          {saving && <Loader2 className="animate-spin" />}
          保存名字
        </Button>
      </DialogFooter>
    </>
  );
}

function RoomMenu({
  state,
  mySeat,
  onSeat,
  onAdjust,
  onRename,
  onEnd,
}: {
  state: GameState;
  mySeat: number | null;
  onSeat: (s: number | null) => void;
  onAdjust: () => void;
  onRename: () => void;
  onEnd: () => void;
}) {
  return (
    <Sheet>
      <SheetTrigger render={<Button variant="ghost" size="icon" aria-label="更多" />}>
        <MoreHorizontal />
      </SheetTrigger>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>对局设置</SheetTitle>
          <SheetDescription>
            {state.config.playerCount === 3 ? "三人" : "四人"} · {state.config.length === "tonpuu" ? "东风" : "半庄"} · 起始{" "}
            {fmt(state.config.startPoints)} · 返点 {fmt(state.config.returnPoints)} · 马 {state.config.uma.join("/")}
          </SheetDescription>
        </SheetHeader>
        <div className="space-y-4 px-4 pb-6">
          <div>
            <div className="mb-2 text-sm font-medium">我是</div>
            <div className="flex flex-wrap gap-2">
              {state.players.map((p, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => onSeat(mySeat === i ? null : i)}
                  className={cn(
                    "rounded-lg border px-3 py-1.5 text-sm",
                    mySeat === i ? "border-primary bg-primary text-primary-foreground" : "hover:bg-accent",
                  )}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
          <Button variant="outline" className="w-full justify-start" onClick={onRename}>
            <Pencil />
            修改玩家名字
          </Button>
          <Button variant="outline" className="w-full justify-start" onClick={onAdjust}>
            <Scale />
            手动调整点数
          </Button>
          {!state.finished && (
            <Button variant="outline" className="w-full justify-start" onClick={onEnd}>
              <Pencil />
              提前结束对局
            </Button>
          )}
          <Link href="/calc" className="block text-sm text-primary underline-offset-4 hover:underline">
            打开单局算番
          </Link>
          <Link href="/" className="block text-sm text-primary underline-offset-4 hover:underline">
            返回首页
          </Link>
          <p className="text-xs text-muted-foreground">
            本程序以 AGPL-3.0 开源。
            <a
              href="https://github.com/lezaijjh/riichi-scorer"
              className="ml-1 underline underline-offset-4 hover:text-foreground"
            >
              获取源码
            </a>
          </p>
        </div>
      </SheetContent>
    </Sheet>
  );
}
