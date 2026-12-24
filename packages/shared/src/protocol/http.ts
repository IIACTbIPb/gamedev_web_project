import type { ClassId } from '../archetypes';
import type { ZoneId } from '../world';

// Всё, что происходит до входа в мир, идёт обычными HTTP-запросами.

export interface Credentials {
  login: string;
  password: string;
}

export interface AuthResponse {
  /** Передаётся в заголовке `Authorization: Bearer` и при открытии сокета. */
  token: string;
}

export interface CreateCharacterRequest {
  name: string;
  classId: ClassId;
}

export interface CharacterSummary {
  id: string;
  name: string;
  classId: ClassId;
  level: number;
  zoneId: ZoneId;
}

export const MAX_CHARACTERS_PER_ACCOUNT = 5;
export const NAME_LENGTH = { min: 3, max: 16 } as const;
export const PASSWORD_LENGTH = { min: 8, max: 72 } as const;
