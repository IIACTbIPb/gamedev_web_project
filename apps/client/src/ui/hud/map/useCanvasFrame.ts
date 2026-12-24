import { useEffect, useEffectEvent, useRef, type RefObject } from 'react';

type Draw = (context: CanvasRenderingContext2D, size: { width: number; height: number }) => void;

const MAX_RATIO = 2;

/** Перерисовывает холст каждый кадр, минуя React. Координаты внутри `draw` — CSS-пиксели. */
export const useCanvasFrame = (draw: Draw): RefObject<HTMLCanvasElement | null> => {
  const ref = useRef<HTMLCanvasElement>(null);
  const onFrame = useEffectEvent(draw);

  useEffect(() => {
    const canvas = ref.current!;
    const context = canvas.getContext('2d')!;
    let request = 0;
    const frame = () => {
      request = requestAnimationFrame(frame);
      const { clientWidth: width, clientHeight: height } = canvas;
      const ratio = Math.min(window.devicePixelRatio, MAX_RATIO);
      const [pixelWidth, pixelHeight] = [width, height].map((side) => Math.round(side * ratio));
      if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
      if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, width, height);
      onFrame(context, { width, height });
    };
    frame();
    return () => cancelAnimationFrame(request);
  }, []);

  return ref;
};
