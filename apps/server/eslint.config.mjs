import js from '@eslint/js';
import prettierRecommended from 'eslint-plugin-prettier/recommended';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default defineConfig([
  globalIgnores(['dist', 'eslint.config.mjs']),
  js.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  prettierRecommended,
  {
    languageOptions: {
      globals: { ...globals.node, ...globals.jest },
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
  },
  {
    // Правила игры не зависят от фреймворка, сети и базы: их можно тестировать и заменять отдельно.
    files: ['src/game/simulation/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '@nestjs/*',
                'socket.io*',
                'drizzle-orm*',
                '**/database/**',
                '**/network/**',
                '**/accounts/**',
                '**/characters/**',
                '**/game.service',
              ],
              message: 'Симуляция не должна знать о Nest, сокетах и базе данных.',
            },
          ],
        },
      ],
    },
  },
]);
