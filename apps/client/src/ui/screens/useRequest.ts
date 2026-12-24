import { useState } from 'react';
import { ApiError } from '@/game/network/api';

/** Состояние одного действия с сервером: идёт ли оно и чем закончилось. */
export const useRequest = () => {
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (action: () => Promise<void>): Promise<void> => {
    setIsPending(true);
    setError(null);
    try {
      await action();
    } catch (reason) {
      if (!(reason instanceof ApiError)) throw reason;
      setError(reason.message);
    } finally {
      setIsPending(false);
    }
  };

  return { run, isPending, error };
};
