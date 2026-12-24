import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import tseslint from 'typescript-eslint';
import eslintPluginPrettierRecommended from 'eslint-plugin-prettier/recommended';
import { defineConfig, globalIgnores } from 'eslint/config';

/** Слои: каждый знает только о тех, что ниже. Нарушение — ошибка линтера, а не договорённость. */
const LAYERS = ['app', 'ui', 'game', 'state', 'content', 'engine'];
const layerBoundaries = LAYERS.slice(1).map((layer, index) => ({
  files: [`src/${layer}/**/*.{ts,tsx}`],
  rules: {
    'no-restricted-imports': [
      'error',
      {
        patterns: [
          {
            group: LAYERS.slice(0, index + 1).flatMap((upper) => [`@/${upper}`, `**/${upper}/**`]),
            message: `Слой ${layer} не должен зависеть от слоёв выше.`,
          },
          ...(layer === 'engine'
            ? [{ group: ['@game/shared'], message: 'Движок не знает правил игры.' }]
            : []),
        ],
      },
    ],
  },
}));

export default defineConfig([
  globalIgnores(['dist']),

  // 1. Базовые конфиги просто кладем в массив
  js.configs.recommended,
  ...tseslint.configs.recommended,
  eslintPluginPrettierRecommended,

  // 2. Наш кастомный конфиг
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
      parserOptions: {
        project: ['./tsconfig.app.json', './tsconfig.node.json'],
        tsconfigRootDir: import.meta.dirname,
      },
    },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],

      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': [
        'warn',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
        },
      ],
      '@typescript-eslint/ban-ts-comment': [
        'error',
        {
          'ts-expect-error': 'allow-with-description',
          'ts-ignore': true,
          'ts-nocheck': true,
          'ts-check': false,
        },
      ],
    },
  },
  ...layerBoundaries,
  // 3. Скрипты сборки работают в Node, а не в браузере
  {
    files: ['scripts/**/*.mjs'],
    languageOptions: { globals: globals.node },
  },
]);
