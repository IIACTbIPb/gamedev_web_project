import {
  CLASS_IDS,
  ITEMS,
  LIVE_ARCHETYPE_IDS,
  MAX_REFINE,
  getItem,
  isEquipItemId,
  putOn,
  type Equipment,
} from '@game/shared';
import { useFrame } from '@react-three/fiber';
import { useRef, useState } from 'react';
import type { Group } from 'three';
import { ActorPreview } from './ActorPreview';

const FRAMES = 3;
/** Каждый предмет — простым и сияющим: у сияния свой шейдер. */
const OUTFITS = Object.keys(ITEMS)
  .filter(isEquipItemId)
  .flatMap((itemId) =>
    [0, MAX_REFINE].map((refine) => {
      const equipment: Equipment = {};
      putOn(equipment, { itemId, refine });
      // То, что подходит всем, показываем на первом классе.
      const classId = getItem(itemId).equip?.classId ?? CLASS_IDS[0];
      return { key: `${itemId}+${refine}`, classId, equipment };
    }),
  );

/**
 * Рисует каждое существо и каждый предмет несколько кадров под экраном загрузки, чтобы текстуры и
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
      {OUTFITS.map(({ key, classId, equipment }) => (
        <ActorPreview key={key} archetypeId={classId} equipment={equipment} />
      ))}
    </group>
  );
};
