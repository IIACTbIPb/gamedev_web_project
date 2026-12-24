import { useMemo, useRef, type MouseEvent, type PointerEvent, type WheelEvent } from 'react';
import { ZONE_NAMES } from '@/content/zones';
import { getActorMarkers, getSelf } from '@/game/map/markers';
import { getMapPicture, type MapPicture } from '@/game/map/mapPicture';
import { getViewYaw } from '@/game/systems/camera';
import { useGameStore } from '@/state';
import {
  drawMarkers,
  drawPicture,
  drawSelf,
  drawViewCone,
  toScreen,
  type MapView,
} from './drawMap';
import { Legend } from './Legend';
import { drawRegionLabels, drawSafeAreas, getRegionLabels } from './regions';
import { useCanvasFrame } from './useCanvasFrame';
import { usePlaceMarkers } from './usePlaceMarkers';
import styles from './WorldMap.module.css';

const MAX_ZOOM = 6;
const WHEEL_STEP = 1.2;
const BUTTON_STEP = 1.6;
/** С этого приближения имена жителей не налезают друг на друга. */
const NAMES_FROM_SCALE = 2.6;
const PULSE_SECONDS = 1.6;

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

/** Не даёт утащить карту за её край; то, что помещается целиком, стоит по центру. */
const clampCenter = (center: number, origin: number, size: number, visible: number): number =>
  visible >= size
    ? origin + size / 2
    : clamp(center, origin + visible / 2, origin + size - visible / 2);

const createCamera = ({ origin, size }: MapPicture) => ({
  x: origin[0] + size[0] / 2,
  z: origin[1] + size[1] / 2,
  /** 1 — видна вся карта. */
  zoom: 1,
});

/** Клик не забирает фокус: иначе пробел нажимал бы кнопку вместо прыжка. */
const keepFocus = (event: MouseEvent) => event.preventDefault();

const drawPulse = (context: CanvasRenderingContext2D, x: number, y: number): void => {
  const phase = (performance.now() / 1000 / PULSE_SECONDS) % 1;
  context.beginPath();
  context.arc(x, y, 8 + phase * 20, 0, Math.PI * 2);
  context.strokeStyle = `rgba(255, 225, 74, ${1 - phase})`;
  context.lineWidth = 3;
  context.stroke();
};

const MapPanel = () => {
  const zoneId = useGameStore((state) => state.zoneId);
  const close = useGameStore((state) => state.toggleMap);
  const places = usePlaceMarkers();
  const labels = useMemo(() => getRegionLabels(zoneId), [zoneId]);
  const wildLabels = useMemo(() => labels.filter(({ isSafe }) => !isSafe), [labels]);
  const picture = getMapPicture(zoneId);
  // Меняется при каждом движении мыши, поэтому живёт мимо React.
  const cameraRef = useRef(createCamera(picture));
  /** Пикселей на метр, когда карта видна целиком. */
  const fitScaleRef = useRef(1);
  const pointerRef = useRef({ x: 0, y: 0 });

  const canvasRef = useCanvasFrame((context, { width, height }) => {
    const camera = cameraRef.current;
    const { origin, size } = picture;
    fitScaleRef.current = Math.min(width / size[0], height / size[1]);
    const scale = fitScaleRef.current * camera.zoom;
    camera.x = clampCenter(camera.x, origin[0], size[0], width / scale);
    camera.z = clampCenter(camera.z, origin[1], size[1], height / scale);
    const view: MapView = { x: camera.x, z: camera.z, scale, width, height };

    drawPicture(context, view, picture);
    drawSafeAreas(context, view, labels);
    const hasNames = scale >= NAMES_FROM_SCALE;
    drawMarkers(context, view, places, hasNames);
    drawMarkers(context, view, getActorMarkers(), hasNames);
    // Вблизи деревню узнают по жителям: её название закрыло бы их имена.
    drawRegionLabels(context, view, hasNames ? wildLabels : labels);

    const self = getSelf();
    if (!self) return;
    const [x, y] = toScreen(view, self.x, self.z);
    drawViewCone(context, x, y, getViewYaw(), 48);
    drawPulse(context, x, y);
    drawSelf(context, x, y, self.yaw, 12);
  });

  /** Приближает, оставляя точку под курсором на месте. */
  const zoomBy = (factor: number, offsetX = 0, offsetY = 0) => {
    const camera = cameraRef.current;
    const zoom = clamp(camera.zoom * factor, 1, MAX_ZOOM);
    // Настолько меньше метров теперь в каждом пикселе.
    const shift = (1 / camera.zoom - 1 / zoom) / fitScaleRef.current;
    camera.x += offsetX * shift;
    camera.z += offsetY * shift;
    camera.zoom = zoom;
  };

  const handleWheel = ({ deltaY, clientX, clientY, currentTarget }: WheelEvent) => {
    const { left, top, width, height } = currentTarget.getBoundingClientRect();
    const factor = deltaY < 0 ? WHEEL_STEP : 1 / WHEEL_STEP;
    zoomBy(factor, clientX - left - width / 2, clientY - top - height / 2);
  };

  const startDrag = ({ currentTarget, pointerId, clientX, clientY }: PointerEvent) => {
    currentTarget.setPointerCapture(pointerId);
    pointerRef.current = { x: clientX, y: clientY };
  };

  const drag = ({ buttons, clientX, clientY }: PointerEvent) => {
    if (buttons === 0) return;
    const camera = cameraRef.current;
    const scale = fitScaleRef.current * camera.zoom;
    camera.x -= (clientX - pointerRef.current.x) / scale;
    camera.z -= (clientY - pointerRef.current.y) / scale;
    pointerRef.current = { x: clientX, y: clientY };
  };

  const showSelf = () => {
    const self = getSelf();
    if (!self) return;
    const camera = cameraRef.current;
    camera.zoom = Math.max(camera.zoom, 3);
    camera.x = self.x;
    camera.z = self.z;
  };

  return (
    <section className={styles.overlay} aria-label="Карта мира">
      <aside className={styles.side}>
        <h2 className={styles.title}>{ZONE_NAMES[zoneId]}</h2>
        <Legend />
        <p className={styles.hint}>Колесо приближает, мышь двигает карту</p>
      </aside>
      <div className={styles.frame}>
        <canvas
          ref={canvasRef}
          className={styles.canvas}
          onWheel={handleWheel}
          onPointerDown={startDrag}
          onPointerMove={drag}
        />
        <button
          className={`${styles.button} ${styles.close}`}
          aria-label="Закрыть карту"
          onMouseDown={keepFocus}
          onClick={close}
        >
          ✕
        </button>
        <div className={styles.controls}>
          <button
            className={styles.button}
            aria-label="Приблизить"
            onMouseDown={keepFocus}
            onClick={() => zoomBy(BUTTON_STEP)}
          >
            +
          </button>
          <button
            className={styles.button}
            aria-label="Отдалить"
            onMouseDown={keepFocus}
            onClick={() => zoomBy(1 / BUTTON_STEP)}
          >
            −
          </button>
          <button className={styles.button} onMouseDown={keepFocus} onClick={showSelf}>
            Где я
          </button>
        </div>
      </div>
    </section>
  );
};

/** Вся карта зоны на весь экран: колесо приближает, мышь двигает. */
export const WorldMap = () => {
  const isOpen = useGameStore((state) => state.isMapOpen);
  const zoneId = useGameStore((state) => state.zoneId);
  return isOpen ? <MapPanel key={zoneId} /> : null;
};
