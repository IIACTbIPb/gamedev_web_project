import {
  ABILITY_SLOTS,
  EQUIP_SLOTS,
  INVENTORY_SIZE,
  ITEMS,
  NPC_IDS,
  SWORD_ATTACK,
  QUEST_IDS,
  type CastRequest,
  type ClientToServerEvents,
  type EnterWorldRequest,
  type ItemId,
  type MoveRequest,
} from '@game/shared';
import { z } from 'zod';

// Типы TypeScript исчезают при сборке, поэтому всё, что пришло из сети, проверяем здесь.
// z.number() в zod 4 сам отклоняет NaN и Infinity.

export type Payload<E extends keyof ClientToServerEvents> = Parameters<
  ClientToServerEvents[E]
>[0];

const ITEM_IDS = Object.keys(ITEMS) as ItemId[];

const coordinate = z.number().min(-1000).max(1000);
const vec3 = z.object({ x: coordinate, y: coordinate, z: coordinate });

export const enterWorldSchema: z.ZodType<EnterWorldRequest> = z.object({
  characterId: z.uuid(),
});

export const moveSchema: z.ZodType<MoveRequest> = z.object({
  position: vec3,
  yaw: z.number(),
  locomotion: z.enum(['idle', 'run', 'airborne']),
  aiming: z.boolean(),
});

export const castSchema: z.ZodType<CastRequest> = z.object({
  castId: z.int().nonnegative(),
  slot: z.enum(ABILITY_SLOTS),
  step: z
    .int()
    .nonnegative()
    .max(SWORD_ATTACK.length - 1)
    .optional(),
  yaw: z.number(),
  direction: vec3,
  viewTime: z.number(),
});

const slot = z
  .int()
  .nonnegative()
  .max(INVENTORY_SIZE - 1);

export const useItemSchema: z.ZodType<Payload<'useItem'>> = z.object({
  slot,
});

export const equipItemSchema: z.ZodType<Payload<'equipItem'>> = z.object({
  slot,
});

export const unequipItemSchema: z.ZodType<Payload<'unequipItem'>> = z.object({
  slot: z.enum(EQUIP_SLOTS),
});

export const refineItemSchema: z.ZodType<Payload<'refineItem'>> = z.object({
  npcId: z.enum(NPC_IDS),
  target: z.union([
    z.strictObject({ bag: slot }),
    z.strictObject({ worn: z.enum(EQUIP_SLOTS) }),
  ]),
});

export const buyItemSchema: z.ZodType<Payload<'buyItem'>> = z.object({
  npcId: z.enum(NPC_IDS),
  itemId: z.enum(ITEM_IDS),
  quantity: z.int().min(1).max(99),
});

export const sellItemSchema: z.ZodType<Payload<'sellItem'>> = z.object({
  npcId: z.enum(NPC_IDS),
  slot,
});

export const questSchema: z.ZodType<Payload<'acceptQuest'>> = z.object({
  questId: z.enum(QUEST_IDS),
});
