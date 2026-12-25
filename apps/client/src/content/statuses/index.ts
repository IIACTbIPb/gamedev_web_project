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
  /** Пока статус действует, клинок охвачен прозрачным пламенем. */
  hasBladeFlame?: boolean;
}

export const STATUS_VIEWS: Record<StatusId, StatusView> = {
  sprint: { name: 'Спринт', symbol: '🏃', trail: sprintTrail },
  stealth: { name: 'Невидимость', symbol: '👤' },
  swordAura: { name: 'Аура меча', symbol: '✨', hasBladeFlame: true },
  bleeding: { name: 'Кровотечение', symbol: '🩸', isHarmful: true, trail: bloodDrops },
};
