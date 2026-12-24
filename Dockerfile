# Образ игрового сервера. Собирается из корня монорепозитория:
#   docker build -t game-server .

# ==========================================
# База: Node + pnpm версии из поля packageManager
# ==========================================
FROM node:22-alpine AS base
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
WORKDIR /app
# Манифесты копируем отдельно от исходников: пока они не изменились,
# слой с установленными зависимостями берётся из кэша.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/server/package.json ./apps/server/
COPY packages/shared/package.json ./packages/shared/
RUN corepack enable && corepack install

# ==========================================
# Сборка: нужны и devDependencies (nest, tsc)
# ==========================================
FROM base AS builder
# "server..." — сервер и всё, от чего он зависит (shared)
RUN pnpm install --frozen-lockfile --filter "server..."
COPY apps/server ./apps/server
COPY packages/shared ./packages/shared
RUN pnpm --filter "server..." run build

# ==========================================
# Только продакшен-зависимости
# ==========================================
FROM base AS prod-deps
RUN pnpm install --frozen-lockfile --prod --filter "server..."

# ==========================================
# Итоговый образ
# ==========================================
FROM node:22-alpine AS runner
ENV NODE_ENV=production
WORKDIR /app

# pnpm связывает пакеты симлинками (apps/server/node_modules -> node_modules/.pnpm
# и packages/shared), поэтому переносим дерево целиком, с теми же путями.
COPY --from=prod-deps /app ./
COPY --from=builder /app/packages/shared/dist ./packages/shared/dist
COPY --from=builder /app/apps/server/dist ./apps/server/dist
# Миграции сервер накатывает сам при запуске.
COPY apps/server/drizzle ./apps/server/drizzle

USER node

# Настройки при запуске: DATABASE_URL (обязательна), PORT (3001) и CORS_ORIGIN (*)
EXPOSE 3001

CMD ["node", "apps/server/dist/main.js"]
