import type {
  AuthResponse,
  CharacterSummary,
  CreateCharacterRequest,
  Credentials,
} from '@game/shared';
import { useSessionStore } from '@/state';
import { SERVER_URL } from './serverUrl';

/** Ошибка с текстом, который можно показать игроку. */
export class ApiError extends Error {}

const request = async <T>(method: string, path: string, body?: unknown): Promise<T> => {
  const { token, signOut } = useSessionStore.getState();
  let response: Response;
  try {
    response = await fetch(SERVER_URL + path, {
      method,
      headers: {
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError('Сервер недоступен');
  }

  if (response.status === 204) return undefined as T;
  const data: unknown = await response.json().catch(() => null);
  if (response.ok) return data as T;

  // Сессия истекла или закрыта: возвращаем на экран входа.
  if (response.status === 401 && token) signOut();
  const message = (data as { message?: unknown } | null)?.message;
  throw new ApiError(typeof message === 'string' ? message : 'Что-то пошло не так');
};

export const api = {
  register: (credentials: Credentials) =>
    request<AuthResponse>('POST', '/auth/register', credentials),
  login: (credentials: Credentials) => request<AuthResponse>('POST', '/auth/login', credentials),
  logout: () => request<void>('POST', '/auth/logout'),
  listCharacters: () => request<CharacterSummary[]>('GET', '/characters'),
  createCharacter: (character: CreateCharacterRequest) =>
    request<CharacterSummary>('POST', '/characters', character),
  deleteCharacter: (id: string) => request<void>('DELETE', `/characters/${id}`),
};
