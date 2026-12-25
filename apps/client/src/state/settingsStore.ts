import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type KeyMap = {
  forward: string[];
  backward: string[];
  left: string[];
  right: string[];
  attack: string[];
  skill1: string[];
  skill2: string[];
  quickItem: string[];
  inventory: string[];
  interact: string[];
  map: string[];
};

const defaultKeybinds: KeyMap = {
  forward: ['ArrowUp', 'KeyW'],
  backward: ['ArrowDown', 'KeyS'],
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  attack: ['Space'],
  skill1: ['KeyE'],
  skill2: ['KeyR'],
  quickItem: ['KeyQ'],
  inventory: ['KeyI'],
  interact: ['KeyF'],
  map: ['KeyM'],
};

interface SettingsState {
  isNight: boolean;
  hasShadows: boolean;
  keybinds: KeyMap;
  isOpen: boolean; // Открыто ли меню настроек

  sensitivity: number;
  aimSensitivity: number;

  toggleMenu: () => void;
  setNightMode: (isNight: boolean) => void;
  setShadows: (hasShadows: boolean) => void;
  setKeybind: (action: keyof KeyMap, code: string) => void;
  resetKeybinds: () => void;

  setSensitivity: (val: number) => void;
  setAimSensitivity: (val: number) => void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      isNight: false,
      hasShadows: true,
      keybinds: defaultKeybinds,
      isOpen: false,

      sensitivity: 2.0,
      aimSensitivity: 1.0,

      setSensitivity: (sensitivity) => set({ sensitivity }),
      setAimSensitivity: (aimSensitivity) => set({ aimSensitivity }),

      toggleMenu: () => set((state) => ({ isOpen: !state.isOpen })),

      setNightMode: (isNight) => set({ isNight }),
      setShadows: (hasShadows) => set({ hasShadows }),

      setKeybind: (action, code) =>
        set((state) => {
          // Заменяем вторую кнопку (обычно это WASD, а первую - стрелочки - не трогаем)
          // Либо просто перезаписываем весь массив нужной кнопкой
          return {
            keybinds: { ...state.keybinds, [action]: [code] },
          };
        }),

      resetKeybinds: () => set({ keybinds: defaultKeybinds }),
    }),
    {
      name: 'game-settings', // Ключ в localStorage браузера
      version: 2,
      migrate: (persisted, version) => {
        const saved = persisted as SettingsState;
        // До появления деревни ночь стояла по умолчанию — начинаем с дня.
        if (version < 1) saved.isNight = false;
        // Прыжка больше нет, его клавиша досталась атаке.
        if (saved.keybinds) delete (saved.keybinds as { jump?: string[] }).jump;
        return saved;
      },
      partialize: (state) => ({
        isNight: state.isNight,
        hasShadows: state.hasShadows,
        keybinds: state.keybinds,
        sensitivity: state.sensitivity,
        aimSensitivity: state.aimSensitivity,
      }), // Сохраняем только это
      // Действия, появившиеся после сохранения настроек, получают клавиши по умолчанию.
      merge: (persisted, current) => {
        const saved = (persisted ?? {}) as Partial<SettingsState>;
        return { ...current, ...saved, keybinds: { ...current.keybinds, ...saved.keybinds } };
      },
    },
  ),
);
