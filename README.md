# Календарь звонков (продолжение)

[![hexlet-check](https://github.com/d0kur0/ai-for-developers-project-387/actions/workflows/hexlet-check.yml/badge.svg)](https://github.com/d0kur0/ai-for-developers-project-387/actions)

Автоматизация процесса разработки сервиса «Календарь звонков» с помощью ИИ-агентов в GitHub Actions.

Учебный проект Хекслета: https://ru.hexlet.io/programs/ai-for-developers
Исходная версия первого проекта: [`d0kur0/ai-for-developers-project-386@2890e8c`](https://github.com/d0kur0/ai-for-developers-project-386/commit/2890e8c)

## Стек

- TypeScript, Node.js 22/24, Express 5, React 19, Vite 6
- TypeSpec -> OpenAPI 3 -> `openapi-typescript` + `openapi-fetch`
- Vitest, Supertest, ESLint, Docker
- GitHub Actions + OpenCode CLI (`@opencode/cli@2.5.1`) + `mattpocock/skills`

## Установка и запуск

```bash
git clone https://github.com/d0kur0/ai-for-developers-project-387.git
cd ai-for-developers-project-387
npm ci
npm run check
npm start
```

Приложение слушает порт из переменной окружения `PORT` (по умолчанию `8080`). Данные хранятся в памяти процесса (`BookingStore`) и сбрасываются при перезапуске контейнера.

### Запуск в Docker

```bash
docker build -t call-booking-advanced .
docker run --rm -p 8080:8080 -e PORT=8080 call-booking-advanced
```

## Автоматизация и воркфлоу GitHub Actions

Все прогоны доступны на вкладке [Actions](https://github.com/d0kur0/ai-for-developers-project-387/actions). Используемая модель: `opencode/deepseek-v4.1-flash-free` (ключ в секрете `OPENCODE_API_KEY`; токен для веток/PR — `AGENT_GITHUB_TOKEN`; комментарии и issue — `GITHUB_TOKEN`).

| Воркфлоу | Событие | Назначение | Команды вызова / фильтры |
| --- | --- | --- | --- |
| `ci.yml` | `push`, `pull_request` | Единая проверка `npm run check` и проверка актуальности сгенерированных API-артефактов | Автоматически |
| `opencode.yml` | `issue_comment` (`created`), `pull_request_review_comment` (`created`) | Интерактивный агент для разбора, спецификации, тикетов и правок PR | `/oc`, `/opencode` от доверенных участников (`OWNER`/`MEMBER`/`COLLABORATOR`), боты исключены |
| `auto-triage.yml` | `issues` (`opened`) | Предварительный разбор новых обращений | Пропускает тикеты с метками `ticket`/`spec` и ботов |
| `auto-review.yml` | `pull_request` (`opened`, `synchronize`, `reopened`) | Независимое read-only ревью по критериям из `REVIEW.md` | Только ветки этого репозитория, без утечки секретов в форки |
| `scheduled-audit.yml` | `schedule` (`0 6 * * *`), `workflow_dispatch` | Ежедневный аудит состояния приложения и создание issue по новым находкам без дублей | По расписанию (1 раз в сутки) или вручную |
| `release-please.yml` | `push` в `main` | Подготовка release-PR по Conventional Commits | Автоматически |

## Ограничения и безопасность

- `opencode.json` запрещает файловым инструментам доступ за пределы репозитория (`external_directory: deny`) с исключением для `~/.agents/skills/*`.
- **Публикация сессий (`share`)**: отключена — агент запускается с флагом `--archived` и без `--share`, публичные ссылки на сессии OpenCode не создаются; полные логи доступны в GitHub Actions.
- **Лимит вызовов на PR**: в `opencode.yml` перед вызовом модели проверяется общий бюджет (`MAX_PR_RUNS=3`) по истории запусков Actions (`actions: read`, включая `issue_comment`, `pull_request_review_comment` и повторные `run_attempt`). При исчерпании агент не вызывается, а отдельный шаг публикует статус «нужен человек» с причиной `limit_exhausted`, `head SHA` и ссылкой на логи.
- У всех агентных job заданы `timeout-minutes` и `concurrency`.
- Секреты хранятся только в GitHub Actions Secrets (`OPENCODE_API_KEY`, `AGENT_GITHUB_TOKEN`).

---

<details>
<summary>Автоматические тесты Хекслета</summary>

Тесты запускаются на каждый коммит. За запуск отвечает файл `.github/workflows/hexlet-check.yml` — не удаляйте и не переименовывайте ни его, ни репозиторий.

</details>
