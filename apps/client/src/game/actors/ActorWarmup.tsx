import {
  LIVE_ARCHETYPE_IDS,
  MAX_REFINE,
  getItem,
  type EquipItemId,
  type WornItem,
} from '@game/shared';
import { useFrame } from '@react-three/fiber';
import { useRef, useState } from 'react';
import type { Group } from 'three';
import { ARMOR_VIEWS } from '@/content/armor';
import { ActorPreview } from './ActorPreview';

const FRAMES = 3;
/** Каждый доспех — простым и сияющим: у сияния свой шейдер. */
const OUTFITS: readonly WornItem[] = (Object.keys(ARMOR_VIEWS) as EquipItemId[]).flatMap(
  (itemId) => [
    { itemId, refine: 0 },
    { itemId, refine: MAX_REFINE },
  ],
);

/**
 * Рисует каждое существо и каждый доспех несколько кадров под экраном загрузки, чтобы текстуры и
 * шейдеры попали на видеокарту до первой встречи с ним.
 */
export const ActorWarmup = () => {
  const groupRef = useRef<Group>(null);
  const framesLeft = useRef(FRAMES);
  const [isDone, setIsDone] = useState(false);

  useFrame(() => {
    groupRef.current?.traverse((object) => {
      object.frustumCulled = false;
    });
    if (framesLeft.current-- === 0) setIsDone(true);
  });

  if (isDone) return null;
  return (
    <group ref={groupRef} scale={1e-4}>
      {LIVE_ARCHETYPE_IDS.map((id) => (
        <ActorPreview key={id} archetypeId={id} />
      ))}
      {OUTFITS.map((worn) => (
        <ActorPreview
          key={`${worn.itemId}+${worn.refine}`}
          archetypeId={getItem(worn.itemId).equip!.classId}
          worn={worn}
        />
      ))}
    </group>
  );
};
