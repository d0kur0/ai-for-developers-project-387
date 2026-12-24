# Календарь звонков (продолжение)

[![hexlet-check](https://github.com/d0kur0/ai-for-developers-project-387/actions/workflows/hexlet-check.yml/badge.svg)](https://github.com/d0kur0/ai-for-developers-project-387/actions)

Автоматизация процесса разработки сервиса «Календарь звонков» с помощью ИИ-агентов в GitHub Actions.

- **Работающее приложение из первого проекта (Render)**: https://ai-for-developers-project-386-em51.onrender.com *(бесплатный инстанс засыпает после 15 минут бездействия)*
- **Учебный проект Хекслета**: https://ru.hexlet.io/programs/ai-for-developers
- **Исходная версия первого проекта**: [`d0kur0/ai-for-developers-project-386@2890e8c`](https://github.com/d0kur0/ai-for-developers-project-386/commit/2890e8c) (актуализирована до `f7576ee` с Playwright E2E)

## Стек

- TypeScript, Node.js 22/24, Express 5, React 19, Vite 6
- TypeSpec -> OpenAPI 3 -> `openapi-typescript` + `openapi-fetch`
- Vitest, Supertest, Playwright, ESLint, Docker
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

Все прогоны доступны на вкладке [Actions](https://github.com/d0kur0/ai-for-developers-project-387/actions). Используемая модель: `opencode/deepseek-v4.1-flash-free` (ключ в секрете `OPENCODE_API_KEY`; токен для веток/PR — fine-grained PAT `AGENT_GITHUB_TOKEN` с правами только на `Contents` и `Pull requests`; комментарии и issue — встроенный `GITHUB_TOKEN`).

| Воркфлоу | Событие | Назначение | Команды вызова / фильтры |
| --- | --- | --- | --- |
| `ci.yml` | `push`, `pull_request` | Единая проверка (`npm run generate`, lint, typecheck, Vitest, сборка, Playwright `--trace=on`), проверка точного `head.sha` и загрузка артефакта `browser-verify-<sha>` | Автоматически |
| `opencode.yml` | `issue_comment` (`created`), `pull_request_review_comment` (`created`) | Интерактивный агент для разбора, спецификации, тикетов, `implement-spec` и правок PR | `/oc`, `/opencode` от доверенных участников (`OWNER`/`MEMBER`/`COLLABORATOR`), боты исключены |
| `auto-triage.yml` | `issues` (`opened`) | Предварительный разбор новых обращений | Пропускает тикеты с метками `ticket`/`spec` и ботов |
| `auto-review.yml` | `pull_request` (`opened`, `synchronize`, `reopened`) | Независимое read-only ревью по критериям из `REVIEW.md` | Только ветки этого репозитория, без утечки секретов в форки |
| `scheduled-audit.yml` | `schedule` (`0 6 * * *`), `workflow_dispatch` | Ежедневный аудит состояния приложения (`npm run check` + проверка `APP_URL`), сохранение отчёта артефактом и создание issue по новым находкам без дублей | По расписанию (1 раз в сутки) или вручную |
| `release-please.yml` | `push` в `main` | Подготовка и обновление release-PR по Conventional Commits | Автоматически |

## Ограничения и безопасность

- `opencode.json` запрещает файловым инструментам доступ за пределы репозитория (`external_directory: deny`) с исключением для `~/.agents/skills/*`.
- **Публикация сессий (`share`)**: отключена — агент запускается с флагом `--archived` и без `--share`, публичные ссылки на сессии OpenCode не создаются; полные логи доступны в GitHub Actions.
- **Лимит вызовов на PR**: в `opencode.yml` перед вызовом модели проверяется общий бюджет (`MAX_PR_RUNS=3`) по истории запусков Actions (`actions: read`, включая `issue_comment`, `pull_request_review_comment` и повторные `run_attempt`). При исчерпании агент не вызывается, а отдельный шаг публикует статус «нужен человек» с причиной `limit_exhausted`, `head SHA` и ссылкой на логи.
- У всех агентных job заданы `timeout-minutes` и `concurrency`.
- Секреты хранятся только в GitHub Actions Secrets (`OPENCODE_API_KEY`, `AGENT_GITHUB_TOKEN`).

## Результаты демонстрационного цикла и аудита

### Цикл доработки «Отмена предстоящего бронирования владельцем»
1. **Входящее обращение и автотриаж**: issue [#3](https://github.com/d0kur0/ai-for-developers-project-387/issues/3) -> автоматический разбор (`Auto Triage`: [run 51605236066](https://github.com/d0kur0/ai-for-developers-project-387/actions/runs/51605236066)) с уточняющими вопросами.
2. **Спецификация и тикеты через `/oc`**: [run 51609562825](https://github.com/d0kur0/ai-for-developers-project-387/actions/runs/51609562825) -> спецификация [#4](https://github.com/d0kur0/ai-for-developers-project-387/issues/4) (основной, негативный и соседний сценарии) и тикеты [#5](https://github.com/d0kur0/ai-for-developers-project-387/issues/5), [#6](https://github.com/d0kur0/ai-for-developers-project-387/issues/6) (`#6 blocked by #5`), привязанные как sub-issues к `#3`.
3. **Согласование и реализация (`implement-spec`)**: подтверждение в [#3](https://github.com/d0kur0/ai-for-developers-project-387/issues/3#issuecomment-8037130545) -> [run 51610260059](https://github.com/d0kur0/ai-for-developers-project-387/actions/runs/51610260059) -> агент открыл PR [#7](https://github.com/d0kur0/ai-for-developers-project-387/pull/7) с TDD-логами падения и прохождения тестов, заполненными проверками, риском и планом отката.
4. **Авторевью и правки по обоим видам комментариев**:
   - Независимое авторевью: [run 51611218383](https://github.com/d0kur0/ai-for-developers-project-387/actions/runs/51611218383) и повторное [run 51612638149](https://github.com/d0kur0/ai-for-developers-project-387/actions/runs/51612638149).
   - Общий комментарий в обсуждении PR (`issue_comment`) -> [run 51611782815](https://github.com/d0kur0/ai-for-developers-project-387/actions/runs/51611782815) -> коммит `a892847` (обновление списка при ошибке отмены, регрессионный E2E-тест и правило в `REVIEW.md`).
   - Построчный комментарий в diff (`pull_request_review_comment`, `OwnerPage.tsx:122`) -> [run 51612396009](https://github.com/d0kur0/ai-for-developers-project-387/actions/runs/51612396009) -> коммит `abc6ccb` (`data-testid` и `aria-label`).
5. **Исчерпание бюджета вызовов на PR (`limit_exhausted`)**: учебный запрос сверх лимита 3/3 -> [run 51612738008](https://github.com/d0kur0/ai-for-developers-project-387/actions/runs/51612738008) остановился за 5 секунд **до вызова модели** и опубликовал `limit_exhausted`, `head SHA` (`abc6ccb4187e8e6e14686b166640057dbf823363`) и ссылку на логи.
6. **Независимая браузерная проверка по `head SHA` и слияние**: [CI run 51612638160](https://github.com/d0kur0/ai-for-developers-project-387/actions/runs/51612638160) проверил точный `head SHA` `abc6ccb4187e8e6e14686b166640057dbf823363` и сохранил артефакт `browser-verify-abc6ccb4187e8e6e14686b166640057dbf823363` (Playwright traces). После разбора замечаний и решения человека PR #7 влит в `main` (`3a75ecc`), а `release-please` ([run 51613005827](https://github.com/d0kur0/ai-for-developers-project-387/actions/runs/51613005827)) обновил release-PR [#1](https://github.com/d0kur0/ai-for-developers-project-387/pull/1).

### Регулярный аудит (`scheduled-audit.yml`)
- **Запуск 1 (учебная находка `demo_finding=true`)**: [run 51604044829](https://github.com/d0kur0/ai-for-developers-project-387/actions/runs/51604044829), сохранён артефакт `audit-report-51604044829`; агент создал явно помеченный учебный issue [#2](https://github.com/d0kur0/ai-for-developers-project-387/issues/2) (`[TRAINING FINDING] audit-demo-csp-header`).
- **Запуск 2 (повтор с той же находкой)**: [run 51605230860](https://github.com/d0kur0/ai-for-developers-project-387/actions/runs/51605230860), артефакт `audit-report-51605230860`; агент проверил открытые issue, обнаружил `#2` и не создал дубликат.

## Выводы о работе GitHub-агента

- **Что потребовало уточнений и исправлений в воркфлоу**:
  1. На первом запуске `opencode.yml` в PR шаг подсчёта бюджета упал, потому что `gh pr view` вызывался до `actions/checkout` без явного `-R "${{ github.repository }}"`. Исправлено в `29082de` вместе с явным `ref: ${{ steps.budget.outputs.head_ref }}` в `actions/checkout`, чтобы агент при работе в PR сразу оказывался на нужной ветке, а не на `main`.
  2. Потребовалась аккуратная обработка YAML-многострочников в шаге публикации причины остановки (`36f59df`): перенос на `printf` устранил риск поломки отступов.
- **Что сработало хорошо**:
  1. Разделение токенов (`GITHUB_TOKEN` для комментариев/issue, `AGENT_GITHUB_TOKEN` для веток/PR) обеспечило автоматический запуск `CI` и `Auto Review` на PR агента без зацикливания комментариев и автотриажа.
  2. Независимое авторевью по `REVIEW.md` дало предметные замечания (в том числе пометило правку `REVIEW.md` внутри проверяемого PR и ветку `catch` в `OwnerPage.tsx`), не пытаясь само менять код.
  3. Подсчёт лимита `MAX_PR_RUNS=3` по истории запусков GitHub Actions (`actions: read`) надёжно остановил 4-й вызов за 5 секунд до обращения к модели.

---

<details>
<summary>Автоматические тесты Хекслета</summary>

Тесты запускаются на каждый коммит. За запуск отвечает файл `.github/workflows/hexlet-check.yml` — не удаляйте и не переименовывайте ни его, ни репозиторий.

</details>
