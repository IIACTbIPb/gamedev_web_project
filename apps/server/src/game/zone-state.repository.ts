import { Inject, Injectable } from '@nestjs/common';
import type { ZoneId } from '@game/shared';
import { sql } from 'drizzle-orm';
import type { Database } from '../database/database';
import { DATABASE } from '../database/database.module';
import { zoneState } from '../database/schema';

@Injectable()
export class ZoneStateRepository {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  async loadAll(): Promise<Partial<Record<ZoneId, Record<string, unknown>>>> {
    const zones: Partial<Record<ZoneId, Record<string, unknown>>> = {};
    for (const { zoneId, key, value } of await this.db.select().from(zoneState))
      (zones[zoneId] ??= {})[key] = value;
    return zones;
  }

  async save(
    zoneId: ZoneId,
    changes: readonly [key: string, value: unknown][],
  ): Promise<void> {
    if (changes.length === 0) return;
    const updatedAt = new Date();
    await this.db
      .insert(zoneState)
      .values(
        changes.map(([key, value]) => ({ zoneId, key, value, updatedAt })),
      )
      .onConflictDoUpdate({
        target: [zoneState.zoneId, zoneState.key],
        set: { value: sql`excluded.value`, updatedAt },
      });
  }
}
