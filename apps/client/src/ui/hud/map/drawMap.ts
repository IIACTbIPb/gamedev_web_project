import type { MapMarker, MapMarkerKind } from '@/game/map/markers';
import type { MapPicture } from '@/game/map/mapPicture';

type Context = CanvasRenderingContext2D;

/** Какой кусок мира показан на холсте. */
export interface MapView {
  /** Точка мира в центре холста. */
  x: number;
  z: number;
  /** Пикселей на метр. */
  scale: number;
  /** Размер холста, CSS-пиксели. */
  width: number;
  height: number;
}

export type Self = { x: number; z: number; yaw: number };

const OUTLINE = '#1c130c';
const LABEL_FONT = "'Montserrat', sans-serif";

export const toScreen = (view: MapView, x: number, z: number): [number, number] => [
  view.width / 2 + (x - view.x) * view.scale,
  view.height / 2 + (z - view.z) * view.scale,
];

/** Поворот стрелки, смотрящей вверх. `yaw` = 0 — это юг, то есть вниз по карте. */
const toHeading = (yaw: number): number => Math.PI - yaw;

export const drawPicture = (context: Context, view: MapView, picture: MapPicture): void => {
  const [left, top] = toScreen(view, picture.origin[0], picture.origin[1]);
  context.imageSmoothingQuality = 'high';
  context.drawImage(
    picture.canvas,
    left,
    top,
    picture.size[0] * view.scale,
    picture.size[1] * view.scale,
  );
};

/** Строка с тёмной обводкой: читается и на воде, и на снегу. */
export const drawLabel = (
  context: Context,
  text: string,
  x: number,
  y: number,
  { size, color, weight = 700 }: { size: number; color: string; weight?: number },
): void => {
  context.font = `${weight} ${size}px ${LABEL_FONT}`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.lineJoin = 'round';
  context.lineWidth = Math.max(3, size / 4);
  context.strokeStyle = 'rgba(28, 19, 12, 0.85)';
  context.strokeText(text, x, y);
  context.fillStyle = color;
  context.fillText(text, x, y);
};

const fillOutlined = (context: Context, color: string): void => {
  context.fillStyle = color;
  context.strokeStyle = OUTLINE;
  context.lineWidth = 1.5;
  context.fill();
  context.stroke();
};

/** Отметки различаются и формой, не только цветом. */
const SHAPES: Record<MapMarkerKind, (context: Context, x: number, y: number) => void> = {
  creature: (context, x, y) => {
    context.beginPath();
    context.arc(x, y, 3.5, 0, Math.PI * 2);
    fillOutlined(context, '#ff5238');
  },
  player: (context, x, y) => {
    context.beginPath();
    context.moveTo(x, y - 6);
    context.lineTo(x + 5, y);
    context.lineTo(x, y + 6);
    context.lineTo(x - 5, y);
    context.closePath();
    fillOutlined(context, '#6fd0ff');
  },
  npc: (context, x, y) => {
    context.beginPath();
    context.rect(x - 3.5, y - 3.5, 7, 7);
    fillOutlined(context, '#8fe39a');
  },
  portal: (context, x, y) => {
    context.beginPath();
    context.arc(x, y, 6, 0, Math.PI * 2);
    fillOutlined(context, '#8d6bff');
    context.beginPath();
    context.arc(x, y, 2.5, 0, Math.PI * 2);
    context.fillStyle = '#efe8ff';
    context.fill();
  },
  fishing: (context, x, y) => {
    context.beginPath();
    context.ellipse(x - 1, y, 5, 3, 0, 0, Math.PI * 2);
    context.moveTo(x + 3, y);
    context.lineTo(x + 7, y - 3);
    context.lineTo(x + 7, y + 3);
    context.closePath();
    fillOutlined(context, '#f2f6f7');
  },
};

export const drawMarker = (context: Context, marker: MapMarker, x: number, y: number): void => {
  const { kind, quest } = marker;
  if (quest) drawLabel(context, quest.symbol, x, y, { size: 19, color: quest.color, weight: 900 });
  else SHAPES[kind](context, x, y);
};

/** За краем холста отметки не рисуем. */
const EDGE = 12;

export const drawMarkers = (
  context: Context,
  view: MapView,
  markers: readonly MapMarker[],
  hasNames = false,
): void => {
  for (const marker of markers) {
    const [x, y] = toScreen(view, marker.x, marker.z);
    if (x < -EDGE || y < -EDGE || x > view.width + EDGE || y > view.height + EDGE) continue;
    drawMarker(context, marker, x, y);
    if (hasNames && marker.name)
      drawLabel(context, marker.name, x, y + 17, { size: 12, color: '#f6ecd2' });
  }
};

/** Стрелка своего персонажа. */
export const drawSelf = (context: Context, x: number, y: number, yaw: number, size = 9): void => {
  context.save();
  context.translate(x, y);
  context.rotate(toHeading(yaw));
  context.beginPath();
  context.moveTo(0, -size);
  context.lineTo(size * 0.72, size * 0.8);
  context.lineTo(0, size * 0.4);
  context.lineTo(-size * 0.72, size * 0.8);
  context.closePath();
  fillOutlined(context, '#ffe14a');
  context.restore();
};

const VIEW_CONE = Math.PI / 6;

/** Куда смотрит камера: по нему проще всего сверить карту с экраном. */
export const drawViewCone = (
  context: Context,
  x: number,
  y: number,
  yaw: number,
  length: number,
): void => {
  const middle = toHeading(yaw) - Math.PI / 2;
  const glow = context.createRadialGradient(x, y, 0, x, y, length);
  glow.addColorStop(0, 'rgba(255, 250, 210, 0.55)');
  glow.addColorStop(1, 'rgba(255, 250, 210, 0)');
  context.beginPath();
  context.moveTo(x, y);
  context.arc(x, y, length, middle - VIEW_CONE, middle + VIEW_CONE);
  context.closePath();
  context.fillStyle = glow;
  context.fill();
};
