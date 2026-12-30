import type { NextRequest } from "next/server";
import { mutateRoomSchema } from "@/lib/game/schema";
import type { RoomData } from "@/lib/game/types";
import { crossSiteRejected, readJson } from "@/lib/http";
import { actionSeatsValid, getRoom, saveRoom } from "@/lib/rooms";

export async function GET(request: NextRequest, ctx: { params: Promise<{ code: string }> }) {
  const { code } = await ctx.params;
  const room = await getRoom(code);
  if (!room) return Response.json({ error: "房间不存在" }, { status: 404 });
  const sinceParam = request.nextUrl.searchParams.get("since");
  const since = sinceParam === null || sinceParam === "" ? NaN : Number(sinceParam);
  if (Number.isFinite(since) && since === room.version) {
    return Response.json({ unchanged: true, version: room.version }, { headers: { "cache-control": "no-store" } });
  }
  return Response.json(room, { headers: { "cache-control": "no-store" } });
}

export async function POST(request: NextRequest, ctx: { params: Promise<{ code: string }> }) {
  const rejected = crossSiteRejected(request);
  if (rejected) return rejected;
  const { code } = await ctx.params;
  const parsed = mutateRoomSchema.safeParse(await readJson(request));
  if (!parsed.success) return Response.json({ error: "请求格式无效" }, { status: 400 });
  const body = parsed.data;

  const room = await getRoom(code);
  if (!room) return Response.json({ error: "房间不存在" }, { status: 404 });
  if (room.version !== body.baseVersion) {
    return Response.json({ error: "对局已被其他人更新", room }, { status: 409 });
  }

  const data: RoomData = { ...room.data, actions: [...room.data.actions] };
  switch (body.op) {
    case "push": {
      if (!actionSeatsValid(body.action, data.config.playerCount)) {
        return Response.json({ error: "座位信息无效" }, { status: 400 });
      }
      if (data.actions.length >= 400) {
        return Response.json({ error: "这局记录已满，请新建对局" }, { status: 400 });
      }
      data.actions.push({ ...body.action, at: Date.now() });
      break;
    }
    case "remove": {
      if (body.index >= data.actions.length) {
        return Response.json({ error: "记录不存在" }, { status: 400 });
      }
      data.actions.splice(body.index, 1);
      break;
    }
    case "rename": {
      if (body.players.length !== data.config.playerCount) {
        return Response.json({ error: "人数不一致" }, { status: 400 });
      }
      data.players = body.players;
      break;
    }
  }

  const saved = await saveRoom(code, body.baseVersion, data);
  if (!saved) {
    const latest = await getRoom(code);
    return Response.json({ error: "对局已被其他人更新", room: latest }, { status: 409 });
  }
  return Response.json(saved);
}
