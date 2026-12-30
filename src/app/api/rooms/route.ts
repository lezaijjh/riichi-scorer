import { createRoomSchema } from "@/lib/game/schema";
import { crossSiteRejected, readJson } from "@/lib/http";
import { createRoom } from "@/lib/rooms";

export async function POST(request: Request) {
  const rejected = crossSiteRejected(request);
  if (rejected) return rejected;
  const parsed = createRoomSchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return Response.json({ error: "对局设置无效" }, { status: 400 });
  }
  const { config, players } = parsed.data;
  if (players.length !== config.playerCount || config.uma.length !== config.playerCount) {
    return Response.json({ error: "人数与设置不一致" }, { status: 400 });
  }
  const room = await createRoom({ config, players, actions: [] });
  return Response.json(room, { status: 201 });
}
