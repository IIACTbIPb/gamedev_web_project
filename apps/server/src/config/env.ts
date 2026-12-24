import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { PACKAGE_ROOT } from '../common/package-root';

const schema = z
  .object({
    NODE_ENV: z.string().default('development'),
    PORT: z.coerce.number().int().default(3001),
    CORS_ORIGIN: z.string().default('*'),
    /** Без неё сервер поднимает встроенный Postgres (PGlite) — удобно для разработки. */
    DATABASE_URL: z.url().optional(),
    /** Папка встроенной базы; `memory://` — не сохранять на диск. */
    PGLITE_DIR: z.string().default(join(PACKAGE_ROOT, '.data', 'pglite')),
  })
  .refine((env) => env.NODE_ENV !== 'production' || env.DATABASE_URL, {
    message: 'в production обязательна',
    path: ['DATABASE_URL'],
  });

export type Env = z.infer<typeof schema>;

/** Читает настройки один раз при старте: ошибка в них должна уронить сервер сразу. */
export const loadEnv = (): Env => {
  const file = join(PACKAGE_ROOT, '.env');
  if (existsSync(file)) process.loadEnvFile(file);
  const result = schema.safeParse(process.env);
  if (!result.success)
    throw new Error(`Настройки сервера:\n${z.prettifyError(result.error)}`);
  return result.data;
};
