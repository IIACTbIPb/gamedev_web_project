# 🎮 3D Multiplayer Web Game (Monorepo)

Это базовый шаблон для создания многопользовательской 3D-игры в браузере. Проект построен на современной масштабируемой архитектуре с использованием монорепозитория.

## 🛠 Стек технологий

- **Монорепозиторий:** Turborepo + pnpm
- **Клиент (Frontend):** React, Vite, Three.js, React Three Fiber (R3F), Rapier 3D (физика), ECS (koota)
- **Сервер (Backend):** NestJS, Socket.io (WebSockets), PostgreSQL + Drizzle ORM, zod (проверка входящих данных)
- **Общее (Shared):** правила игры как данные, протокол, карты, полёт снарядов и попадания

## 📂 Структура проекта

- `apps/client` — Frontend-приложение (3D сцена и UI).
- `apps/server` — Backend-приложение (авторитетный игровой сервер, тик 20 Гц).
- `packages/shared` — Правила игры, общие для клиента и сервера.

Устройство проекта и рецепты «как добавить класс, моба, навык, зону, механику» — в [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## 🚀 Как запустить локально

### 1. Требования
- Node.js (v22.12+)
- pnpm (v9.6.0)

### 2. Установка

Клонируйте репозиторий и установите зависимости:
```bash
git clone https://github.com/IIACTbIPb/gamedev_web_project.git
cd gamedev_web_project
pnpm install
```

### 3. Настройка окружения

Для локального запуска ничего настраивать не нужно. Другие адреса и своя база задаются в файлах:

- `apps/client/.env` — `VITE_SOCKET_URL`, адрес сервера (по умолчанию `http://localhost:3001`);
- `apps/server/.env` — образец в `apps/server/.env.example`.

Без `DATABASE_URL` сервер хранит аккаунты и мир во встроенной базе `apps/server/.data`. Чтобы начать с чистого листа, остановите сервер и удалите эту папку.

### 4. Запуск

Запустите клиент и сервер одновременно одной командой из корня проекта:
```bash
pnpm dev
```

- **Клиент:** http://localhost:5173
- **Сервер:** http://localhost:3001

> 💡 **Подсказка:** чтобы проверить мультиплеер на одном компьютере, откройте второе окно в режиме инкогнито и войдите под другим аккаунтом: один аккаунт играет только из одного места.

## 🗄 База данных

Схема — `apps/server/src/database/schema.ts`. После её изменения создайте миграцию; сервер применит её при запуске:

```bash
pnpm --filter server db:generate
```

## 🐳 Запуск в Docker

`docker compose up --build` поднимает PostgreSQL, сервер и клиент. Настройки описаны в начале `docker-compose.yml`; пароль базы задайте до первого запуска.

## ✅ Проверки

```bash
pnpm test                          # юнит-тесты
pnpm --filter server test:e2e      # сервер через настоящий сокет
pnpm lint
pnpm build
```

## 🏘 Модели и текстуры мира

Мир собирается кодом из `apps/client/scripts/world-kit`. После правок там:

```bash
pnpm --filter client assets:world      # постройки, растения, предметы, покрытия земли
pnpm --filter client assets:figures    # звери и жители
```

## 📦 Тяжёлые модели

Исходники лежат в `apps/client/assets-src`, в игру попадают сжатые копии из `apps/client/public`. После замены исходника:

```bash
pnpm --filter client assets:optimize
```
