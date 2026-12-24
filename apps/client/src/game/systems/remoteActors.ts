import { audio } from '@/engine/audio/AudioEngine';
import { getActorView } from '@/content/registry';
import type { System } from '../context';
import { serverClock } from '../network/serverClock';
import { Body, Health, Identity, Motion, Position, Snapshots, world } from '../world';

/** Двигает чужих игроков и мобов плавно между снапшотами сервера. */
export const remoteActorsSystem: System = () => {
  const time = serverClock.renderTime();
  for (const entity of world.query(Snapshots, Body)) {
    const state = entity.get(Snapshots)!.sample(time);
    if (!state) continue;

    const motion = entity.get(Motion)!;
    const position = entity.get(Position)!;
    if (state.aiming && !motion.aiming && entity.get(Health)!.hp > 0) {
      const { abilities } = getActorView(entity.get(Identity)!.archetypeId);
      audio.play(abilities.primary?.aim?.sounds, position);
    }

    position.set(state.x, state.y, state.z);
    motion.yaw = state.yaw;
    motion.locomotion = state.locomotion;
    motion.aiming = state.aiming;
    entity.get(Body)!.setNextKinematicTranslation(position);
  }
};
