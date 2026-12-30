"use client";

import { ArrowRight, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { forgetRoom, getRecentRooms, type RecentRoom } from "@/lib/local";
import { extractRoomCode } from "@/lib/room-code";

export function JoinRoomForm() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const clean = extractRoomCode(code);
  const remain = Math.max(0, 6 - clean.length);
  return (
    <form
      className="mt-4 space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (clean.length === 6) router.push(`/room/${clean}`);
      }}
    >
      <div className="flex gap-2">
        <Input
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="房间码或房间链接"
          autoCapitalize="characters"
          autoComplete="off"
          className="h-10 font-mono text-lg tracking-[0.3em] uppercase"
          aria-label="房间码"
        />
        <Button type="submit" size="lg" disabled={clean.length !== 6}>
          加入
          <ArrowRight />
        </Button>
      </div>
      {code.trim().length > 0 && clean.length < 6 && (
        <p className="text-xs text-muted-foreground">
          {clean.length > 0 ? `房间码是 6 位，还差 ${remain} 位。` : "请输入 6 位房间码，或粘贴房间链接。"}
        </p>
      )}
    </form>
  );
}

export function RecentRooms() {
  const [rooms, setRooms] = useState<RecentRoom[] | null>(null);
  useEffect(() => {
    // localStorage only exists in the browser, so read it after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setRooms(getRecentRooms());
  }, []);
  if (rooms === null) return <div className="mt-4 h-16 animate-pulse rounded-lg bg-muted" />;
  if (rooms.length === 0) {
    return <p className="mt-4 text-sm text-muted-foreground">还没有对局。新建一局后，房间会出现在这里。</p>;
  }
  return (
    <ul className="mt-3 divide-y">
      {rooms.slice(0, 6).map((r) => (
        <li key={r.code} className="flex items-center gap-2">
          <Link href={`/room/${r.code}`} className="flex min-w-0 flex-1 items-center gap-3 py-2.5 hover:text-primary">
            <span className="rounded-md bg-muted px-2 py-0.5 font-mono text-sm">{r.code}</span>
            <span className="truncate text-sm">{r.players.join(" · ")}</span>
            <span className="ml-auto shrink-0 text-xs text-muted-foreground">
              {r.playerCount === 3 ? "三麻" : "四麻"} · {new Date(r.visitedAt).toLocaleDateString("zh-CN")}
            </span>
          </Link>
          <button
            type="button"
            aria-label="从列表移除"
            className="rounded p-1 text-muted-foreground hover:text-destructive"
            onClick={() => {
              forgetRoom(r.code);
              setRooms(getRecentRooms());
            }}
          >
            <X className="size-4" />
          </button>
        </li>
      ))}
    </ul>
  );
}
