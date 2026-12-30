import "server-only";
import { randomInt } from "node:crypto";
import { sql } from "@/lib/db";
import type { GameAction, RoomData } from "@/lib/game/types";

export interface Room {
  code: string;
  version: number;
  data: RoomData;
  updatedAt: string;
}

// No 0/O/1/I/L so codes are easy to read aloud across the table.
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

function newCode() {
  let code = "";
  for (let i = 0; i < 6; i++) code += ALPHABET[randomInt(ALPHABET.length)];
  return code;
}

export function normalizeCode(code: string) {
  return code.trim().toUpperCase();
}

interface Row {
  code: string;
  version: number;
  data: RoomData | string;
  updated_at: Date | string;
}

function toRoom(row: Row): Room {
  return {
    code: row.code,
    version: row.version,
    data: typeof row.data === "string" ? (JSON.parse(row.data) as RoomData) : row.data,
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

export async function createRoom(data: RoomData): Promise<Room> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const rows = await sql<Row>(
      `insert into rooms (code, data) values ($1, $2::jsonb)
       on conflict (code) do nothing
       returning code, version, data, updated_at`,
      [newCode(), JSON.stringify(data)],
    );
    if (rows[0]) return toRoom(rows[0]);
  }
  throw new Error("Could not allocate a room code");
}

export async function getRoom(code: string): Promise<Room | null> {
  const rows = await sql<Row>("select code, version, data, updated_at from rooms where code = $1", [
    normalizeCode(code),
  ]);
  return rows[0] ? toRoom(rows[0]) : null;
}

/** Compare-and-set: returns the updated room, or null if `baseVersion` is stale. */
export async function saveRoom(code: string, baseVersion: number, data: RoomData): Promise<Room | null> {
  const rows = await sql<Row>(
    `update rooms set data = $3::jsonb, version = version + 1, updated_at = now()
     where code = $1 and version = $2
     returning code, version, data, updated_at`,
    [normalizeCode(code), baseVersion, JSON.stringify(data)],
  );
  return rows[0] ? toRoom(rows[0]) : null;
}

export function actionSeatsValid(action: GameAction, playerCount: number): boolean {
  const ok = (s: number | null | undefined) => s == null || s < playerCount;
  switch (action.type) {
    case "win":
      return (
        action.riichi.every(ok) &&
        action.wins.every(
          (w) => ok(w.winner) && ok(w.loser) && ok(w.pao) && w.winner !== w.loser,
        ) &&
        new Set(action.wins.map((w) => w.loser)).size === 1 &&
        (action.wins.length === 1 || action.wins[0].loser !== null)
      );
    case "draw":
      return action.tenpai.every(ok) && action.riichi.every(ok) && (action.nagashi ?? []).every(ok);
    case "abortive":
      return action.riichi.every(ok);
    case "adjust":
      return action.deltas.length === playerCount;
    case "end":
      return true;
  }
}
