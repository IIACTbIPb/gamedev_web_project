/** Игровые часы в секундах. Единая шкала для кулдаунов, действий и снарядов. */
export const gameNow = (): number => performance.now() / 1000;
