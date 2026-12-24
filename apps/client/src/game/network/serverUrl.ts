/** Один сервер отвечает и за HTTP (вход, персонажи), и за сокет (мир). */
export const SERVER_URL: string = import.meta.env.VITE_SOCKET_URL || 'http://localhost:3001';
