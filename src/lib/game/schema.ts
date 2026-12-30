import { z } from "zod";

const seat = z.number().int().min(0).max(3);
const seats = z.array(seat).max(4);

export const rulesSchema = z.object({
  kuitan: z.boolean(),
  akaDora: z.boolean(),
  kiriageMangan: z.boolean(),
  kazoeYakuman: z.boolean(),
  doubleYakuman: z.boolean(),
  multipleYakuman: z.boolean(),
  sanmaTsumoLoss: z.boolean(),
});

export const configSchema = z.object({
  playerCount: z.union([z.literal(3), z.literal(4)]),
  length: z.enum(["tonpuu", "hanchan"]),
  startPoints: z.number().int().min(1000).max(1_000_000),
  returnPoints: z.number().int().min(0).max(1_000_000),
  uma: z.array(z.number().min(-1000).max(1000)).min(3).max(4),
  tobi: z.boolean(),
  leftoverToTop: z.boolean(),
  rules: rulesSchema,
});

const winSchema = z.object({
  winner: seat,
  loser: seat.nullable(),
  han: z.number().int().min(0).max(100),
  fu: z.number().int().min(0).max(200),
  yakuman: z.number().int().min(0).max(8),
  yaku: z.array(z.string().max(40)).max(40).optional(),
  pao: seat.nullable().optional(),
});

export const actionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("win"), wins: z.array(winSchema).min(1).max(3), riichi: seats, at: z.number().optional() }),
  z.object({
    type: z.literal("draw"),
    tenpai: seats,
    riichi: seats,
    nagashi: seats.optional(),
    at: z.number().optional(),
  }),
  z.object({
    type: z.literal("abortive"),
    reason: z.enum(["kyuushu", "suufon", "suucha", "suukan", "sanchahou", "other"]),
    riichi: seats,
    at: z.number().optional(),
  }),
  z.object({
    type: z.literal("adjust"),
    deltas: z.array(z.number().int().min(-1_000_000).max(1_000_000)).min(3).max(4),
    note: z.string().max(100).optional(),
    at: z.number().optional(),
  }),
  z.object({ type: z.literal("end"), at: z.number().optional() }),
]);

export const createRoomSchema = z.object({
  config: configSchema,
  players: z.array(z.string().trim().min(1).max(16)).min(3).max(4),
});

export const mutateRoomSchema = z.discriminatedUnion("op", [
  z.object({ op: z.literal("push"), baseVersion: z.number().int(), action: actionSchema }),
  z.object({ op: z.literal("remove"), baseVersion: z.number().int(), index: z.number().int().min(0) }),
  z.object({
    op: z.literal("rename"),
    baseVersion: z.number().int(),
    players: z.array(z.string().trim().min(1).max(16)).min(3).max(4),
  }),
]);
