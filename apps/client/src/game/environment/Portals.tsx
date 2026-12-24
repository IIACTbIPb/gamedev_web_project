import type { LevelMap, PortalDefinition } from '@game/shared';
import { Billboard, Text } from '@react-three/drei';
import { useState } from 'react';
import { PORTAL_GLOW } from '@/content/world';
import { ZONE_NAMES } from '@/content/zones';
import { createPortalGlow } from '@/engine/world/portalGlow';

/** Высота над помостом, метры: середина проёма арки и место для названия над ней. */
const GLOW_HEIGHT = 3.9;
const NAME_HEIGHT = 11.8;

const Portal = ({ portal, map }: { portal: PortalDefinition; map: LevelMap }) => {
  const { at, to } = portal;
  const [glow] = useState(() => createPortalGlow(PORTAL_GLOW));
  return (
    <group position={[at[0], map.onGround(at).y, at[1]]}>
      <primitive object={glow} position-y={GLOW_HEIGHT} />
      <Billboard position={[0, NAME_HEIGHT, 0]}>
        <Text fontSize={0.8} color="#ffb7a6" outlineWidth={0.06} outlineColor="#000000">
          {ZONE_NAMES[to.zoneId]}
        </Text>
      </Billboard>
    </group>
  );
};

interface PortalsProps {
  portals: readonly PortalDefinition[];
  map: LevelMap;
}

/** Сияние внутри арок. Сами врата — объекты карты, а переход выполняет сервер. */
export const Portals = ({ portals, map }: PortalsProps) =>
  portals.map((portal) => <Portal key={portal.id} portal={portal} map={map} />);
