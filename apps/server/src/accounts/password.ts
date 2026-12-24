import {
  randomBytes,
  scrypt,
  timingSafeEqual,
  type BinaryLike,
} from 'node:crypto';
import { promisify } from 'node:util';

const deriveKey = promisify<BinaryLike, BinaryLike, number, Buffer>(scrypt);
const KEY_LENGTH = 64;

export const hashPassword = async (password: string): Promise<string> => {
  const salt = randomBytes(16);
  const key = await deriveKey(password, salt, KEY_LENGTH);
  return `${salt.toString('base64')}:${key.toString('base64')}`;
};

export const verifyPassword = async (
  password: string,
  hash: string,
): Promise<boolean> => {
  const [salt, expected] = hash
    .split(':')
    .map((part) => Buffer.from(part, 'base64'));
  if (!salt || expected?.length !== KEY_LENGTH) return false;
  return timingSafeEqual(await deriveKey(password, salt, KEY_LENGTH), expected);
};
