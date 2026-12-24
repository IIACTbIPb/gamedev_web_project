import { Injectable } from '@nestjs/common';
import type {
  ClientToServerEvents,
  ServerEvent,
  ServerEventArgs,
  ServerToClientEvents,
} from '@game/shared';
import type { DefaultEventsMap, Server, Socket } from 'socket.io';
import type { Outbox } from '../simulation/outbox';

export interface SocketData {
  accountId: string;
}

export type GameServer = Server<
  ClientToServerEvents,
  ServerToClientEvents,
  DefaultEventsMap,
  SocketData
>;
export type GameSocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  DefaultEventsMap,
  SocketData
>;

/** Доставляет события симуляции через socket.io. Сессия — это id сокета. */
@Injectable()
export class SocketOutbox implements Outbox {
  private server?: GameServer;

  attach(server: GameServer): void {
    this.server = server;
  }

  send<E extends ServerEvent>(
    sessionIds: readonly string[],
    event: E,
    ...args: ServerEventArgs<E>
  ): void {
    if (!this.server) return;
    const sockets = this.server.to([...sessionIds]);
    // Устаревший снапшот бесполезен: при забитом канале его лучше потерять, чем копить.
    (event === 'snapshot' ? sockets.volatile : sockets).emit(event, ...args);
  }
}
