import { getItem } from '@game/shared';
import { useGameStore } from '@/state';
import type { System } from '../context';
import { session } from '../network/session';
import { getLocalPlayer } from '../world';

/** Клавиши, не связанные с движением и боем. */
export const hotkeysSystem: System = ({ input }) => {
  if (!getLocalPlayer()) return;
  const { inventory, toggleInventory, toggleMap } = useGameStore.getState();

  if (input.wasPressed('inventory')) toggleInventory();
  if (input.wasPressed('map')) toggleMap();
  if (input.wasPressed('quickItem')) {
    const slot = inventory.findIndex((stack) => stack && getItem(stack.itemId).use);
    if (slot >= 0) session.useItem(slot);
  }
};
