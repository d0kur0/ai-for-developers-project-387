# AGENTS.md

## Команды проекта

- `npm ci` — установка зависимостей.
- `npm run generate` — генерация OpenAPI из TypeSpec (`api/main.tsp`) и клиентского SDK (`client/src/api/schema.d.ts`).
- `npm run check` — единая проверка (генерация, ESLint, typecheck, Vitest, сборка клиента и сервера). Запускается локально и в CI.
- `npm run dev:server` / `npm run dev:client` — локальный запуск бэкенда и фронтенда.
- `npm run build && npm start` — сборка и запуск production-сервера на `PORT` (по умолчанию `8080`).

## Структура и генерируемые файлы

- `api/main.tsp` — источник правды для HTTP API (Design First).
- `api/generated/openapi.yaml` и `client/src/api/schema.d.ts` — **генерируемые файлы, не править вручную**. При изменении контракта правьте `api/main.tsp` и запускайте `npm run generate`.
- `client/src/api/client.ts` — типизированный клиент поверх `openapi-fetch`. Все вызовы API на фронтенде идут только через него.
- `server/src/` — Express-сервер, доменная логика бронирования и раздача статики фронтенда.
- `GLOSSARY.md` — словарь предметной области.
- `REVIEW.md` — критерии ревью для независимого ревьюера.
- `docs/adr/` — архитектурные решения (ADR).

## Скиллы и трекер

- Конфигурация трекера и путей документов хранится в `docs/agents/config.md`.
- Трекер задач: GitHub Issues репозитория `d0kur0/ai-for-developers-project-387`.
- Рабочий цикл: `/grill-with-docs` -> `/wayfinder` -> `/to-spec` -> `/to-tickets` -> `/implement-spec`.

## Коммиты

- Использовать Conventional Commits (`feat:`, `fix:`, `chore:`, `docs:`, `test:`).
- Коммиты реализации должны ссылаться на номер тикета в GitHub Issues, например: `feat: заметка к бронированию (#1)`.
