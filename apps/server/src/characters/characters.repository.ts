import { Inject, Injectable } from '@nestjs/common';
import {
  CLASS_IDS,
  EQUIP_SLOTS,
  INVENTORY_SIZE,
  START_ZONE,
  ZONES,
  getItem,
  getLevelMap,
  getStats,
  isClassId,
  isEquipItemId,
  isItemId,
  isQuestId,
  isZoneId,
  putOn,
  type CharacterSummary,
  type ClassId,
  type CreateCharacterRequest,
  type Equipment,
  type InventorySlots,
  type QuestId,
  type QuestLog,
} from '@game/shared';
import { and, asc, count, eq, inArray, sql } from 'drizzle-orm';
import type { Database } from '../database/database';
import { DATABASE } from '../database/database.module';
import {
  characterEquipment,
  characterItems,
  characterQuests,
  characters,
} from '../database/schema';
import type { PlayerState } from '../game/simulation/actors/player';

const summary = {
  id: characters.id,
  name: characters.name,
  classId: sql<ClassId>`${characters.classId}`,
  level: characters.level,
  zoneId: characters.zoneId,
};

/** Герои убранных из игры классов остаются в базе, но игроку не видны. */
const isOwnedBy = (accountId: string) =>
  and(
    eq(characters.accountId, accountId),
    inArray(characters.classId, CLASS_IDS),
  );

const getSpawnPosition = () => {
  const { level, spawnPoint } = ZONES[START_ZONE];
  return getLevelMap(level).onGround(spawnPoint.at);
};

/** Единственное место, которое знает, как персонаж разложен по таблицам. */
@Injectable()
export class CharactersRepository {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  list(accountId: string): Promise<CharacterSummary[]> {
    return this.db
      .select(summary)
      .from(characters)
      .where(isOwnedBy(accountId))
      .orderBy(asc(characters.createdAt));
  }

  async count(accountId: string): Promise<number> {
    const [row] = await this.db
      .select({ total: count() })
      .from(characters)
      .where(isOwnedBy(accountId));
    return row.total;
  }

  async create(
    accountId: string,
    { name, classId }: CreateCharacterRequest,
  ): Promise<CharacterSummary> {
    const [created] = await this.db
      .insert(characters)
      .values({
        accountId,
        name,
        classId,
        level: 1,
        xp: 0,
        hp: getStats(classId, 1, []).maxHp,
        zoneId: START_ZONE,
        ...getSpawnPosition(),
        yaw: 0,
      })
      .returning(summary);
    return created;
  }

  async delete(accountId: string, id: string): Promise<boolean> {
    const deleted = await this.db
      .delete(characters)
      .where(and(eq(characters.id, id), eq(characters.accountId, accountId)))
      .returning({ id: characters.id });
    return deleted.length > 0;
  }

  /** null, если персонажа нет или он чужой. */
  async load(accountId: string, id: string): Promise<PlayerState | null> {
    const [row] = await this.db
      .select()
      .from(characters)
      .where(and(eq(characters.id, id), eq(characters.accountId, accountId)));
    if (!row || !isClassId(row.classId)) return null;

    const items = await this.db
      .select()
      .from(characterItems)
      .where(eq(characterItems.characterId, id));
    const inventory: InventorySlots = Array.from(
      { length: INVENTORY_SIZE },
      () => null,
    );
    for (const { slot, itemId, quantity, refine } of items) {
      // Предмет могли убрать из игры: старое сохранение не должно ломать вход.
      if (slot < INVENTORY_SIZE && isItemId(itemId))
        inventory[slot] = { itemId, quantity, ...(refine > 0 && { refine }) };
    }

    const equipment: Equipment = {};
    const equipmentRows = await this.db
      .select()
      .from(characterEquipment)
      .where(eq(characterEquipment.characterId, id));
    // Предмет или место могли убрать из игры.
    for (const { slot, itemId, refine } of equipmentRows)
      if (isEquipItemId(itemId) && getItem(itemId).equip?.slot === slot)
        putOn(equipment, { itemId, refine });

    const quests: QuestLog = {};
    const questRows = await this.db
      .select()
      .from(characterQuests)
      .where(eq(characterQuests.characterId, id));
    for (const { questId, progress, isDone } of questRows)
      if (isQuestId(questId)) quests[questId] = { progress, isDone };

    const isZoneAlive = isZoneId(row.zoneId);
    const { name, classId, level, xp, hp, gold, x, y, z, yaw } = row;
    return {
      characterId: id,
      name,
      classId,
      level,
      xp,
      hp,
      zoneId: isZoneAlive ? row.zoneId : START_ZONE,
      position: isZoneAlive ? { x, y, z } : getSpawnPosition(),
      yaw,
      inventory,
      equipment,
      gold,
      quests,
    };
  }

  /**
   * Всё или ничего: иначе сбой между таблицами мог бы удвоить или потерять предметы.
   * Удалённого персонажа сохранять некуда — это не ошибка.
   */
  async save(state: PlayerState): Promise<void> {
    const { characterId, level, xp, hp, gold, zoneId, position, yaw } = state;
    await this.db.transaction(async (tx) => {
      const updated = await tx
        .update(characters)
        .set({
          level,
          xp,
          hp,
          gold,
          zoneId,
          ...position,
          yaw,
          updatedAt: new Date(),
        })
        .where(eq(characters.id, characterId))
        .returning({ id: characters.id });
      if (updated.length === 0) return;

      await tx
        .delete(characterItems)
        .where(eq(characterItems.characterId, characterId));
      const rows = state.inventory.flatMap((stack, slot) =>
        stack ? [{ characterId, slot, ...stack }] : [],
      );
      if (rows.length > 0) await tx.insert(characterItems).values(rows);

      await tx
        .delete(characterEquipment)
        .where(eq(characterEquipment.characterId, characterId));
      const equipped = EQUIP_SLOTS.flatMap((slot) => {
        const worn = state.equipment[slot];
        return worn ? [{ characterId, slot, ...worn }] : [];
      });
      if (equipped.length > 0)
        await tx.insert(characterEquipment).values(equipped);

      const questRows = Object.entries(state.quests).map(
        ([questId, quest]) => ({
          characterId,
          questId: questId as QuestId,
          ...quest,
        }),
      );
      if (questRows.length > 0)
        await tx
          .insert(characterQuests)
          .values(questRows)
          .onConflictDoUpdate({
            target: [characterQuests.characterId, characterQuests.questId],
            set: {
              progress: sql`excluded.progress`,
              isDone: sql`excluded.is_done`,
            },
          });
    });
  }
}
