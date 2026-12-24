import { VIEW_RADIUS } from '@game/shared';
import { getActorMarkers, getSelf } from '@/game/map/markers';
import { getMapPicture } from '@/game/map/mapPicture';
import { getViewYaw } from '@/game/systems/camera';
import { useGameStore, useSettingsStore } from '@/state';
import { getKeyLabel } from '../keyLabel';
import { drawMarkers, drawPicture, drawSelf, drawViewCone, type MapView } from './drawMap';
import styles from './Minimap.module.css';
import { useCanvasFrame } from './useCanvasFrame';
import { usePlaceMarkers } from './usePlaceMarkers';

/**
 * Окрестности игрока, север вверху. Край круга — предел, до которого сервер присылает
 * мобов и людей: пусто на мини-карте значит, что там и правда никого.
 */
export const Minimap = () => {
  const places = usePlaceMarkers();
  const zoneId = useGameStore((state) => state.zoneId);
  const toggleMap = useGameStore((state) => state.toggleMap);
  const key = getKeyLabel(useSettingsStore((state) => state.keybinds.map));

  const canvasRef = useCanvasFrame((context, { width, height }) => {
    const self = getSelf();
    if (!self) return;
    const scale = Math.min(width, height) / 2 / VIEW_RADIUS;
    const view: MapView = { x: self.x, z: self.z, scale, width, height };
    drawPicture(context, view, getMapPicture(zoneId));
    drawViewCone(context, width / 2, height / 2, getViewYaw(), width * 0.4);
    drawMarkers(context, view, places);
    drawMarkers(context, view, getActorMarkers());
    drawSelf(context, width / 2, height / 2, self.yaw);
  });

  return (
    <button
      className={styles.minimap}
      aria-label={`Открыть карту мира, клавиша ${key}`}
      // Фокус остаётся у игры: иначе пробел открывал бы карту вместо прыжка.
      onMouseDown={(event) => event.preventDefault()}
      onClick={toggleMap}
    >
      <canvas ref={canvasRef} className={styles.canvas} />
      <span className={styles.north}>С</span>
      <span className={styles.key}>{key}</span>
    </button>
  );
};
