# ADR-0001: Стек приложения и подход Design First

- Статус: Принято
- Дата: 2026-12-24

## Контекст

Приложение «Календарь звонков» должно собираться в один Docker-образ, стартовать без внешних зависимостей, слушать `PORT` и использовать контрактную цепочку `TypeSpec -> OpenAPI -> Client SDK`.

## Решение

- Бэкенд: TypeScript + Node.js 22 + Express 5 (`server/`), раздаёт как `/api/*`, так и собранный фронтенд (`client/dist`).
- Фронтенд: React + TypeScript + Vite (`client/`).
- Контракт: TypeSpec (`api/main.tsp`) компилируется в `api/generated/openapi.yaml`, из которого `openapi-typescript` генерирует типы `client/src/api/schema.d.ts`, используемые через `openapi-fetch` в `client/src/api/client.ts`.
- Проверки: Vitest + Supertest + ESLint + TypeScript объединены в единую команду `npm run check`.

## Последствия

- Один контейнер обслуживает API и UI без отдельного reverse-proxy.
- Любое изменение контракта проверяется на уровне типов фронтенда и тестами сервера.
