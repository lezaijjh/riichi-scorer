"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import type { GameAction, RoomData } from "@/lib/game/types";

export interface ClientRoom {
  code: string;
  version: number;
  data: RoomData;
  updatedAt: string;
}

export type Mutation =
  | { op: "push"; action: GameAction }
  | { op: "remove"; index: number }
  | { op: "rename"; players: string[] };

type Status = "loading" | "ready" | "not-found" | "error";

const POLL_MS = 2500;

export function useRoom(code: string) {
  const [room, setRoom] = useState<ClientRoom | null>(null);
  const [status, setStatus] = useState<Status>("loading");
  const [saving, setSaving] = useState(false);
  const [online, setOnline] = useState(true);
  const versionRef = useRef<number | null>(null);

  const accept = useCallback((next: ClientRoom) => {
    if (versionRef.current === null || next.version >= versionRef.current) {
      versionRef.current = next.version;
      setRoom(next);
    }
  }, []);

  const refresh = useCallback(async () => {
    try {
      const since = versionRef.current;
      const res = await fetch(`/api/rooms/${code}${since !== null ? `?since=${since}` : ""}`, {
        cache: "no-store",
      });
      if (res.status === 404) {
        setStatus("not-found");
        return;
      }
      if (!res.ok) throw new Error(String(res.status));
      const body = await res.json();
      setOnline(true);
      if (!body.unchanged) accept(body as ClientRoom);
      setStatus("ready");
    } catch {
      setOnline(false);
      setStatus((s) => (s === "loading" ? "error" : s));
    }
  }, [code, accept]);

  useEffect(() => {
    // Initial fetch; state updates happen after the response, not during render.
    const id0 = window.setTimeout(() => void refresh(), 0);
    const tick = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    const id = window.setInterval(tick, POLL_MS);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearTimeout(id0);
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [refresh]);

  const mutate = useCallback(
    async (m: Mutation): Promise<boolean> => {
      if (versionRef.current === null) return false;
      setSaving(true);
      try {
        const res = await fetch(`/api/rooms/${code}`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ ...m, baseVersion: versionRef.current }),
        });
        const body = await res.json().catch(() => ({}));
        if (res.status === 409) {
          if (body.room) accept(body.room as ClientRoom);
          toast.warning("其他人刚刚更新了对局，已同步最新记录，请确认后重新提交");
          return false;
        }
        if (!res.ok) {
          toast.error(body.error ?? "保存失败");
          return false;
        }
        accept(body as ClientRoom);
        return true;
      } catch {
        toast.error("网络异常，保存失败");
        return false;
      } finally {
        setSaving(false);
      }
    },
    [code, accept],
  );

  return { room, status, saving, online, mutate, refresh };
}
