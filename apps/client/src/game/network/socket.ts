import type { ClientToServerEvents, ServerToClientEvents } from '@game/shared';
import { io, type Socket } from 'socket.io-client';
import { useSessionStore } from '@/state';
import { SERVER_URL } from './serverUrl';

/** Соединяемся только при входе в мир: в меню хватает HTTP. */
export const socket: Socket<ServerToClientEvents, ClientToServerEvents> = io(SERVER_URL, {
  autoConnect: false,
  transports: ['websocket'],
  // Функция, а не объект: при переподключении возьмёт свежий токен.
  auth: (send) => send({ token: useSessionStore.getState().token }),
});
