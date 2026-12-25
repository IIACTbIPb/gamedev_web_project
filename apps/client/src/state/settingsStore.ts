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
  skill3: string[];
  skill4: string[];
  quickItem: string[];
  inventory: string[];
  interact: string[];
  map: string[];
};

/** Клавиши навыков до того, как они переехали на цифры. */
const OLD_SKILL_KEYS = { skill1: 'KeyE', skill2: 'KeyR', skill3: 'KeyT' };

const defaultKeybinds: KeyMap = {
  forward: ['ArrowUp', 'KeyW'],
  backward: ['ArrowDown', 'KeyS'],
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  attack: ['Space'],
  skill1: ['Digit1', 'Numpad1'],
  skill2: ['Digit2', 'Numpad2'],
  skill3: ['Digit3', 'Numpad3'],
  skill4: ['Digit4', 'Numpad4'],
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
      version: 3,
      migrate: (persisted, version) => {
        const saved = persisted as SettingsState;
        // До появления деревни ночь стояла по умолчанию — начинаем с дня.
        if (version < 1) saved.isNight = false;
        // Прыжка больше нет, его клавиша досталась атаке.
        if (saved.keybinds) delete (saved.keybinds as { jump?: string[] }).jump;
        // Навыки теперь на цифрах; кто назначил им свои клавиши, при них и останется.
        if (version < 3 && saved.keybinds)
          for (const [skill, old] of Object.entries(OLD_SKILL_KEYS)) {
            const action = skill as keyof typeof OLD_SKILL_KEYS;
            if (saved.keybinds[action]?.join() === old)
              delete (saved.keybinds as Partial<KeyMap>)[action];
          }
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
