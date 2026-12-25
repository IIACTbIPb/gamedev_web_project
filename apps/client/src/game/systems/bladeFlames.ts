import type { Entity } from 'koota';
import { STATUS_VIEWS } from '@/content/statuses';
import { BladeFlame } from '@/engine/vfx/BladeFlame';
import { getBlade, getHeldWeapon } from '../actors/holdWeapon';
import type { System } from '../context';
import { Avatar, Health, Statuses, isHidden, world } from '../world';

/** Обычная яркость: пламя прозрачное, за ним видно и меч, и врагов. */
const BRIGHTNESS = 0.85;
/** За сколько секунд пламя разгорается и гаснет. */
const FADE_IN = 0.35;
const FADE_OUT = 0.8;
/** Последние секунды пламя мигает: пора обновлять. */
const WARNING = 4;

const flames = new Map<Entity, { flame: BladeFlame; level: number }>();

/** Сколько секунд пламени осталось; 0 — его нет. */
const getRemaining = (entity: Entity, now: number): number => {
  if (entity.get(Health)!.hp <= 0 || isHidden(entity, now)) return 0;
  let remaining = 0;
  for (const [status, until] of entity.get(Statuses)!)
    if (STATUS_VIEWS[status].hasBladeFlame) remaining = Math.max(remaining, until - now);
  return remaining;
};

/** Держит пламя на клинке, пока действует статус вроде «Ауры меча». */
export const bladeFlamesSystem: System = ({ now, delta }) => {
  for (const entity of world.query(Statuses, Avatar, Health))
    if (!flames.has(entity) && getRemaining(entity, now) > 0)
      flames.set(entity, { flame: new BladeFlame(), level: 0 });

  for (const [entity, entry] of flames) {
    const { flame } = entry;
    const isPresent = entity.isAlive() && entity.has(Avatar);
    const remaining = isPresent ? getRemaining(entity, now) : 0;
    entry.level =
      remaining > 0
        ? Math.min(1, entry.level + delta / FADE_IN)
        : Math.max(0, entry.level - delta / FADE_OUT);
    const weapon = isPresent ? getHeldWeapon(entity.get(Avatar)) : undefined;
    if (!isPresent || (remaining === 0 && (entry.level === 0 || !weapon))) {
      flame.dispose();
      flames.delete(entity);
      continue;
    }
    if (!weapon) continue;
    // После смены меча модель в руке новая: перевешиваем пламя на неё.
    if (flame.mesh.parent !== weapon) {
      const { from, to } = getBlade(weapon.geometry);
      flame.setLine(from, to);
      weapon.add(flame.mesh);
    }
    const isEnding = remaining > 0 && remaining < WARNING;
    flame.setPower(BRIGHTNESS * entry.level * (isEnding ? 0.7 + 0.3 * Math.sin(now * 9) : 1));
  }
};
