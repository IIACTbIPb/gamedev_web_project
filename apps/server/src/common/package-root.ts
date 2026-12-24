import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';

const findUp = (directory: string): string =>
  existsSync(join(directory, 'package.json'))
    ? directory
    : findUp(dirname(directory));

/** Папка apps/server. Код лежит то в src/, то в dist/, поэтому ищем её, а не считаем «../». */
export const PACKAGE_ROOT = findUp(__dirname);
