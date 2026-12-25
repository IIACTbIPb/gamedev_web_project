import { CanvasTexture } from 'three';

export interface Layer {
  color: string;
  /** Длина относительно дальности навыка. */
  length: number;
  width?: number;
  strength: number;
  /** Крен вокруг направления полёта, радианы, и подъём вперёд: дуги, встающие над землёй. */
  roll?: number;
  pitch?: number;
}

export interface WaveLook {
  /** С какой заточки меча. */
  from: number;
  glow: string;
  sparks: string;
  layers: readonly Layer[];
}

/** Чем лучше заточен меч, тем богаче волна. */
const LOOKS: readonly WaveLook[] = [
  {
    from: 0,
    glow: '#eaffd8',
    sparks: '#e6edff',
    layers: [
      { color: '#c9d4ff', length: 1, strength: 1.2 },
      { color: '#9cc4c8', length: 1.2, width: 1.12, strength: 0.55 },
    ],
  },
  {
    from: 4,
    glow: '#b8ffd6',
    sparks: '#ffe08a',
    layers: [
      { color: '#ffc21f', length: 1, strength: 1.05 },
      { color: '#ff6a1c', length: 1.24, width: 1.18, strength: 0.6 },
    ],
  },
  {
    from: 7,
    glow: '#fff3c0',
    sparks: '#9fe4ff',
    layers: [
      { color: '#ffb84a', length: 0.56, width: 0.7, strength: 0.95 },
      { color: '#3fb6ff', length: 0.95, strength: 1.15 },
      { color: '#ff7a26', length: 1.3, width: 1.2, strength: 0.65 },
    ],
  },
  {
    from: 9,
    glow: '#ffe2ff',
    sparks: '#ff9dff',
    layers: [
      { color: '#4a4dff', length: 1.28, width: 1.2, strength: 0.95 },
      { color: '#b43cff', length: 0.92, strength: 1.1 },
      { color: '#ff3fe0', length: 0.78, width: 0.8, strength: 0.95, roll: 0.95, pitch: 0.42 },
      { color: '#ff3fe0', length: 0.52, width: 0.8, strength: 0.85, roll: -0.8, pitch: 0.75 },
    ],
  },
];
export const MAX_LAYERS = Math.max(...LOOKS.map(({ layers }) => layers.length));

export const getWaveLook = (refine: number): WaveLook =>
  LOOKS.findLast(({ from }) => refine >= from)!;

/** Мягкое пятно света. */
export const createGlowTexture = (): CanvasTexture => {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d')!;
  context.translate(size / 2, size / 2);
  const light = context.createRadialGradient(0, 0, 0, 0, 0, size / 2);
  light.addColorStop(0, '#fff');
  light.addColorStop(0.35, 'rgba(255,255,255,0.75)');
  light.addColorStop(0.5, 'rgba(255,255,255,0.28)');
  light.addColorStop(1, 'rgba(255,255,255,0)');
  context.fillStyle = light;
  context.fillRect(-size / 2, -size / 2, size, size);
  return new CanvasTexture(canvas);
};
