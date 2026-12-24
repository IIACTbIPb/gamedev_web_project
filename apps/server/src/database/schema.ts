import type { EquipSlot, HeroId, ItemId, QuestId, ZoneId } from '@game/shared';
import { sql } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

// После изменения этого файла: pnpm --filter server db:generate

const createdAt = () =>
  timestamp({ withTimezone: true }).notNull().defaultNow();

export const accounts = pgTable('accounts', {
  id: uuid().primaryKey().defaultRandom(),
  /** В нижнем регистре: Vasya и vasya — один человек. */
  login: text().notNull().unique(),
  passwordHash: text().notNull(),
  createdAt: createdAt(),
});

export const sessions = pgTable(
  'sessions',
  {
    /** Хеш, а не сам токен: утечка базы не даёт войти в чужие аккаунты. */
    tokenHash: text().primaryKey(),
    accountId: uuid()
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    createdAt: createdAt(),
  },
  (table) => [index().on(table.accountId)],
);

export const characters = pgTable(
  'characters',
  {
    id: uuid().primaryKey().defaultRandom(),
    accountId: uuid()
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    name: text().notNull(),
    classId: text().$type<HeroId>().notNull(),
    level: integer().notNull(),
    xp: integer().notNull(),
    hp: integer().notNull(),
    gold: integer().notNull().default(0),
    zoneId: text().$type<ZoneId>().notNull(),
    x: real().notNull(),
    y: real().notNull(),
    z: real().notNull(),
    yaw: real().notNull(),
    createdAt: createdAt(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index().on(table.accountId),
    uniqueIndex('characters_name_unique').on(sql`lower(${table.name})`),
  ],
);

export const characterItems = pgTable(
  'character_items',
  {
    characterId: uuid()
      .notNull()
      .references(() => characters.id, { onDelete: 'cascade' }),
    slot: integer().notNull(),
    itemId: text().$type<ItemId>().notNull(),
    quantity: integer().notNull(),
    refine: integer().notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.characterId, table.slot] })],
);

/** Что надето: по строке на место. */
export const characterEquipment = pgTable(
  'character_equipment',
  {
    characterId: uuid()
      .notNull()
      .references(() => characters.id, { onDelete: 'cascade' }),
    slot: text().$type<EquipSlot>().notNull(),
    itemId: text().$type<ItemId>().notNull(),
    refine: integer().notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.characterId, table.slot] })],
);

export const characterQuests = pgTable(
  'character_quests',
  {
    characterId: uuid()
      .notNull()
      .references(() => characters.id, { onDelete: 'cascade' }),
    questId: text().$type<QuestId>().notNull(),
    progress: integer().notNull(),
    isDone: boolean().notNull(),
  },
  (table) => [primaryKey({ columns: [table.characterId, table.questId] })],
);

/** Долговременное состояние мира: таймеры боссов, события, захваченные точки. */
export const zoneState = pgTable(
  'zone_state',
  {
    zoneId: text().$type<ZoneId>().notNull(),
    key: text().notNull(),
    value: jsonb().notNull(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.zoneId, table.key] })],
);
