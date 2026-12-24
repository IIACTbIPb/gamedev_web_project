import type { StatusId } from '@game/shared';
import type { TrailDefinition } from '@/engine/vfx/types';
import { bloodDrops } from './bloodDrops';
import { sprintTrail } from './sprintTrail';

export interface StatusView {
  name: string;
  /** Значок на панели игрока. */
  symbol: string;
  isHarmful?: boolean;
  /** Частицы, пока статус действует. */
  trail?: TrailDefinition;
}

export const STATUS_VIEWS: Record<StatusId, StatusView> = {
  sprint: { name: 'Спринт', symbol: '🏃', trail: sprintTrail },
  stealth: { name: 'Невидимость', symbol: '👤' },
  bleeding: { name: 'Кровотечение', symbol: '🩸', isHarmful: true, trail: bloodDrops },
};
