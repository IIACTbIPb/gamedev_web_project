import type { ServerEvent, ServerEventArgs } from '@game/shared';

/**
 * Всё, что симуляция знает о сети: «отправь этим сессиям это событие». Благодаря
 * этому мир тестируется без сокетов, а транспорт можно заменить, не трогая правила.
 */
export interface Outbox {
  send<E extends ServerEvent>(
    sessionIds: readonly string[],
    event: E,
    ...args: ServerEventArgs<E>
  ): void;
}
