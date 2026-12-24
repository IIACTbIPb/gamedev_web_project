import { useEffect, useRef } from 'react';
import type { MapMarker } from '@/game/map/markers';
import { drawMarker, drawSelf } from './drawMap';
import styles from './WorldMap.module.css';

const ICON_SIZE = 22;

type Draw = (context: CanvasRenderingContext2D, x: number, y: number) => void;

const marker =
  (options: Pick<MapMarker, 'kind' | 'quest'>): Draw =>
  (context, x, y) =>
    drawMarker(context, { ...options, x: 0, z: 0 }, x, y);

const ENTRIES: readonly { text: string; draw: Draw }[] = [
  { text: 'Вы', draw: (context, x, y) => drawSelf(context, x, y, Math.PI) },
  { text: 'Игроки рядом', draw: marker({ kind: 'player' }) },
  { text: 'Мобы рядом', draw: marker({ kind: 'creature' }) },
  { text: 'Жители', draw: marker({ kind: 'npc' }) },
  {
    text: 'Новое задание',
    draw: marker({ kind: 'npc', quest: { symbol: '!', color: '#ffd24a' } }),
  },
  {
    text: 'Сдать задание',
    draw: marker({ kind: 'npc', quest: { symbol: '?', color: '#ffd24a' } }),
  },
  { text: 'Рыбалка', draw: marker({ kind: 'fishing' }) },
  { text: 'Переход', draw: marker({ kind: 'portal' }) },
];

/** Значок рисует та же функция, что и на карте: подпись не может с ней разойтись. */
const Icon = ({ draw }: { draw: Draw }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const ratio = window.devicePixelRatio;
    canvas.width = canvas.height = ICON_SIZE * ratio;
    const context = canvas.getContext('2d')!;
    context.scale(ratio, ratio);
    draw(context, ICON_SIZE / 2, ICON_SIZE / 2);
  }, [draw]);
  return <canvas ref={ref} style={{ width: ICON_SIZE, height: ICON_SIZE }} />;
};

export const Legend = () => (
  <ul className={styles.legend}>
    {ENTRIES.map(({ text, draw }) => (
      <li key={text}>
        <Icon draw={draw} />
        {text}
      </li>
    ))}
    <li>
      <span className={styles.safeLine} />
      Безопасная зона
    </li>
  </ul>
);
