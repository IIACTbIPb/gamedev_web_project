import {
  START_ZONE,
  type AbilitySlot,
  type Equipment,
  type InventorySlots,
  type NpcId,
  type Progress,
  type QuestLog,
  type RegionDefinition,
  type ZoneId,
} from '@game/shared';
import { create } from 'zustand';

export type Interaction = { type: 'npc'; npcId: NpcId } | { type: 'fish'; npcId?: undefined };

export interface Cooldown {
  /** Игровое время окончания, секунды. */
  endsAt: number;
  duration: number;
}

/**
 * То, что игра показывает интерфейсу. Состояние каждого кадра (позиции, анимации)
 * сюда не попадает — оно живёт в ECS, чтобы не перерисовывать React 60 раз в секунду.
 */
interface GameState {
  isInWorld: boolean;
  zoneId: ZoneId;
  isAiming: boolean;
  isInventoryOpen: boolean;
  isMapOpen: boolean;
  /** Имя убийцы, пока показан экран смерти. */
  killerName: string | null;
  cooldowns: Partial<Record<AbilitySlot, Cooldown>>;
  progress: Progress;
  inventory: InventorySlots;
  equipment: Equipment;
  gold: number;
  quests: QuestLog;
  /** Местность, где стоит игрок. */
  region: RegionDefinition | null;
  /** С кем или с чем можно взаимодействовать прямо сейчас. */
  interaction: Interaction | null;
  /** С кем открыт разговор. */
  dialogNpc: NpcId | null;
  fishing: 'waiting' | 'bite' | null;
  /** Короткие сообщения: улов, награда. */
  notices: readonly { id: number; text: string }[];
  /** Почему игрок оказался в меню: обрыв, вход с другого устройства. */
  notice: string | null;

  enterZone: (
    zone: Pick<GameState, 'zoneId' | 'progress' | 'inventory' | 'equipment' | 'gold' | 'quests'>,
  ) => void;
  leaveWorld: (notice?: string) => void;
  setNotice: (notice: string | null) => void;
  setAiming: (isAiming: boolean) => void;
  toggleInventory: () => void;
  toggleMap: () => void;
  setProgress: (progress: Progress) => void;
  setInventory: (inventory: InventorySlots) => void;
  setEquipment: (equipment: Equipment) => void;
  setGold: (gold: number) => void;
  setQuests: (quests: QuestLog) => void;
  setRegion: (region: RegionDefinition | null) => void;
  setInteraction: (interaction: Interaction | null) => void;
  openDialog: (npcId: NpcId) => void;
  closeDialog: () => void;
  setFishing: (fishing: GameState['fishing']) => void;
  showNotice: (text: string) => void;
  showDeath: (killerName: string) => void;
  hideDeath: () => void;
  startCooldown: (slot: AbilitySlot, now: number, seconds: number) => void;
  clearCooldown: (slot: AbilitySlot) => void;
}

const WORLD_DEFAULTS = {
  isAiming: false,
  isInventoryOpen: false,
  isMapOpen: false,
  killerName: null,
  cooldowns: {},
  region: null,
  interaction: null,
  dialogNpc: null,
  fishing: null,
  notices: [],
};

const NOTICE_MS = 3500;
let nextNoticeId = 0;

export const useGameStore = create<GameState>()((set, get) => ({
  isInWorld: false,
  zoneId: START_ZONE,
  progress: { level: 1, xp: 0 },
  inventory: [],
  equipment: {},
  gold: 0,
  quests: {},
  notice: null,
  ...WORLD_DEFAULTS,

  // Перезарядки сохраняем: переход в другую зону их не сбрасывает.
  enterZone: (zone) =>
    set({
      ...zone,
      isInWorld: true,
      isAiming: false,
      killerName: null,
      notice: null,
      dialogNpc: null,
      fishing: null,
    }),
  leaveWorld: (notice) =>
    set({ ...WORLD_DEFAULTS, isInWorld: false, zoneId: START_ZONE, notice: notice ?? null }),
  setNotice: (notice) => set({ notice }),
  // Вызывается каждый кадр, поэтому подписчиков будим только при реальной смене.
  setAiming: (isAiming) => {
    if (get().isAiming !== isAiming) set({ isAiming });
  },
  toggleInventory: () => set(({ isInventoryOpen }) => ({ isInventoryOpen: !isInventoryOpen })),
  toggleMap: () => set(({ isMapOpen }) => ({ isMapOpen: !isMapOpen })),
  setProgress: (progress) => set({ progress }),
  setInventory: (inventory) => set({ inventory }),
  setEquipment: (equipment) => set({ equipment }),
  setGold: (gold) => set({ gold }),
  setQuests: (quests) => set({ quests }),
  setRegion: (region) => {
    if (get().region !== region) set({ region });
  },
  setInteraction: (interaction) => {
    const current = get().interaction;
    if (current?.type === interaction?.type && current?.npcId === interaction?.npcId) return;
    set({ interaction });
  },
  openDialog: (dialogNpc) => set({ dialogNpc }),
  closeDialog: () => set({ dialogNpc: null }),
  setFishing: (fishing) => set({ fishing }),
  showNotice: (text) => {
    const id = nextNoticeId++;
    set(({ notices }) => ({ notices: [...notices, { id, text }] }));
    setTimeout(
      () => set(({ notices }) => ({ notices: notices.filter((notice) => notice.id !== id) })),
      NOTICE_MS,
    );
  },
  showDeath: (killerName) => set({ killerName, isMapOpen: false }),
  hideDeath: () => set({ killerName: null }),
  startCooldown: (slot, now, duration) =>
    set(({ cooldowns }) => ({
      cooldowns: { ...cooldowns, [slot]: { endsAt: now + duration, duration } },
    })),
  clearCooldown: (slot) =>
    set(({ cooldowns }) => ({ cooldowns: { ...cooldowns, [slot]: undefined } })),
}));
