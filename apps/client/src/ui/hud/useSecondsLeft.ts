import { useEffect, useState } from 'react';
import { gameNow } from '@/game/time';

const REFRESH_MS = 100;

const secondsLeft = (endsAt = 0): number => Math.max(0, Math.ceil(endsAt - gameNow()));

/** Целые секунды до `endsAt` по игровым часам; таймер работает, только пока они идут. */
export const useSecondsLeft = (endsAt?: number): number => {
  const [, refresh] = useState(0);

  useEffect(() => {
    if (endsAt === undefined) return;
    const timer = setInterval(() => {
      refresh((tick) => tick + 1);
      if (secondsLeft(endsAt) === 0) clearInterval(timer);
    }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [endsAt]);

  return secondsLeft(endsAt);
};
