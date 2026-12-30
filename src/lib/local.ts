"use client";

export interface RecentRoom {
  code: string;
  players: string[];
  playerCount: 3 | 4;
  visitedAt: number;
}

const RECENT_KEY = "riichi:recent";
const seatKey = (code: string) => `riichi:seat:${code}`;

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function getRecentRooms(): RecentRoom[] {
  return read<RecentRoom[]>(RECENT_KEY, []).sort((a, b) => b.visitedAt - a.visitedAt);
}

export function rememberRoom(room: Omit<RecentRoom, "visitedAt">) {
  const list = getRecentRooms().filter((r) => r.code !== room.code);
  list.unshift({ ...room, visitedAt: Date.now() });
  localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, 20)));
}

export function forgetRoom(code: string) {
  localStorage.setItem(RECENT_KEY, JSON.stringify(getRecentRooms().filter((r) => r.code !== code)));
}

export function getMySeat(code: string): number | null {
  return read<number | null>(seatKey(code), null);
}

export function setMySeat(code: string, seat: number | null) {
  if (seat === null) localStorage.removeItem(seatKey(code));
  else localStorage.setItem(seatKey(code), JSON.stringify(seat));
}
