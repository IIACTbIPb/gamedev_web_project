import type { ArchetypeId, WornItem } from '@game/shared';
import { useFrame, type ThreeElements } from '@react-three/fiber';
import { getActorView } from '@/content/registry';
import { useActorModel } from './useActorModel';

type ActorPreviewProps = Omit<ThreeElements['group'], 'id'> & {
  archetypeId: ArchetypeId;
  worn?: WornItem;
};

/** Существо вне мира: стоит и дышит. */
export const ActorPreview = ({ archetypeId, worn, ...props }: ActorPreviewProps) => {
  const { object, animator } = useActorModel(archetypeId, worn);
  const { locomotion } = getActorView(archetypeId);

  useFrame((_, delta) => {
    animator.play(locomotion.idle);
    animator.update(delta);
  });

  return (
    <group {...props}>
      <primitive object={object} />
    </group>
  );
};
