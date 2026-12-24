import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface SessionState {
  /** Ключ входа; null — нужно войти. */
  token: string | null;
  signIn: (token: string) => void;
  signOut: () => void;
}

export const useSessionStore = create<SessionState>()(
  persist(
    (set) => ({
      token: null,
      signIn: (token) => set({ token }),
      signOut: () => set({ token: null }),
    }),
    { name: 'game-session' },
  ),
);
