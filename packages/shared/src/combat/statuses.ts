import type { StatModifier } from './stats';

/** Изменение здоровья — единственное, что статус может делать периодически. */
export interface HealthEffect {
  type: 'damage' | 'heal';
  amount: number;
}

export interface StatusDefinition {
  /** Меняет характеристики, пока действует. */
  modifiers?: readonly StatModifier[];
  /** Остальные игроки не видят носителя: сервер вообще не присылает его данные. */
  hidden?: boolean;
  /** Держится на оружии: снял его — статус пропал. */
  needsWeapon?: boolean;
  /** Срабатывает каждые `interval` секунд. */
  periodic?: { interval: number; effects: readonly HealthEffect[] };
}

/**
 * Временные состояния. Новый статус — новая запись: характеристики, видимость и
 * периодический урон сервер и клиент обработают сами.
 */
export const STATUSES = {
  sprint: { modifiers: [{ stat: 'moveSpeed', add: 7 }] },
  stealth: { hidden: true },
  swordAura: { modifiers: [{ stat: 'power', multiply: 1.3 }], needsWeapon: true },
  bleeding: { periodic: { interval: 1, effects: [{ type: 'damage', amount: 4 }] } },
} as const satisfies Record<string, StatusDefinition>;

export type StatusId = keyof typeof STATUSES;

export const getStatus = (id: StatusId): StatusDefinition => STATUSES[id];

export const getStatusModifiers = (ids: Iterable<StatusId>): StatModifier[] =>
  [...ids].flatMap((id) => getStatus(id).modifiers ?? []);
