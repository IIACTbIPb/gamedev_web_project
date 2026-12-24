/**
 * Одна механика. Состояние держит у себя, за временем следит в `update`, на чужие
 * события подписывается через `zone.events`.
 */
export interface System {
  update(): void;
}
