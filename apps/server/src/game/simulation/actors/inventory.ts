import {
  INVENTORY_SIZE,
  getItem,
  type InventorySlots,
  type ItemId,
  type ItemStack,
} from '@game/shared';

/** Сумка: складывает одинаковые предметы в стопки. */
export class Inventory {
  private readonly slots: InventorySlots;

  constructor(slots: InventorySlots = []) {
    this.slots = Array.from(
      { length: INVENTORY_SIZE },
      (_, index) => slots[index] ?? null,
    );
  }

  at(index: number): ItemStack | null {
    return this.slots[index] ?? null;
  }

  /** Возвращает, сколько не поместилось. */
  add(itemId: ItemId, quantity: number): number {
    const { maxStack } = getItem(itemId);
    let left = quantity;
    const put = (index: number, current: number): void => {
      const moved = Math.min(left, maxStack - current);
      if (moved <= 0) return;
      this.slots[index] = { itemId, quantity: current + moved };
      left -= moved;
    };

    // Сначала дополняем начатые стопки, потом занимаем пустые ячейки.
    this.slots.forEach((stack, index) => {
      if (stack?.itemId === itemId) put(index, stack.quantity);
    });
    this.slots.forEach((stack, index) => {
      if (stack === null) put(index, 0);
    });
    return left;
  }

  /** Кладёт предмет как есть, с заточкой. false — места нет. */
  put(stack: ItemStack): boolean {
    const index = this.slots.indexOf(null);
    if (index === -1) return false;
    this.slots[index] = stack;
    return true;
  }

  removeOne(index: number): void {
    const stack = this.slots[index];
    if (!stack) return;
    this.slots[index] =
      stack.quantity > 1 ? { ...stack, quantity: stack.quantity - 1 } : null;
  }

  /** Забирает предметы из любых ячеек. Сколько их есть, проверяет вызывающий. */
  remove(itemId: ItemId, quantity: number): void {
    let left = quantity;
    this.slots.forEach((stack, index) => {
      if (stack?.itemId !== itemId || left === 0) return;
      const taken = Math.min(left, stack.quantity);
      left -= taken;
      this.slots[index] =
        stack.quantity > taken
          ? { ...stack, quantity: stack.quantity - taken }
          : null;
    });
  }

  clear(index: number): void {
    this.replace(index, null);
  }

  replace(index: number, stack: ItemStack | null): void {
    this.slots[index] = stack;
  }

  toSlots(): InventorySlots {
    return this.slots.map((stack) => stack && { ...stack });
  }
}
