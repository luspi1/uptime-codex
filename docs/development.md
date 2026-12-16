# Локальная разработка

Для запуска понадобятся Go 1.25 или новее, Node.js 20.9 или новее с npm и PostgreSQL.
Конфигурация Docker Compose использует PostgreSQL 18.

## Запуск в Windows

В корне репозитория создайте `.env` из шаблона, если его ещё нет. Задайте
`POSTGRES_PASSWORD` в этом файле перед первым запуском контейнера.

```powershell
if (-not (Test-Path -LiteralPath .env)) {
    Copy-Item -LiteralPath .env.example -Destination .env
}
```

Запустите PostgreSQL, проверьте состояние контейнера и запустите бэкенд.

```powershell
docker compose up -d postgres
docker compose ps postgres
.\start-backend.cmd
```

Скрипт один раз создаёт `backend/.env` с адресом базы и случайным JWT-секретом.
Если вы используете существующую базу, укажите её адрес через `DATABASE_URL`.
При прямом запуске `go run ./cmd/server` из `backend/` задайте необходимые переменные
в окружении процесса.

Во втором терминале из корня репозитория запустите фронтенд.

```powershell
Set-Location frontend
npm ci
npm run dev
```

Интерфейс доступен на <http://localhost:3000>. Для проверки бэкенда откройте
<http://localhost:8080/>. Сервер отвечает текстом `Backend is ready.`.

## Настройки

| Переменная | Значение по умолчанию | Назначение |
| --- | --- | --- |
| `POSTGRES_USER` | `uptime` | Пользователь контейнера PostgreSQL |
| `POSTGRES_PASSWORD` | Требуется для Compose | Пароль пользователя PostgreSQL |
| `POSTGRES_DB` | `uptime` | Имя базы |
| `POSTGRES_PORT` | `55432` | Локальный порт PostgreSQL |
| `DATABASE_URL` | Требуется бэкенду | Строка подключения к PostgreSQL. Скрипт запуска может собрать её из настроек выше |
| `JWT_SECRET` | Требуется бэкенду | Случайный секрет для подписи JWT, минимум 32 байта |
| `CLIENT_ORIGIN` | `http://localhost:3000` | Origin браузерного клиента, включая схему и порт |
| `COOKIE_SECURE` | `false` | Установите `true` при использовании HTTPS |
| `PORT` | `8080` | HTTP-порт бэкенда |
| `AVATAR_DIR` | `uploads/avatars` | Каталог аватаров относительно рабочего каталога бэкенда или абсолютный путь. Для стартового скрипта задавайте в окружении процесса |
| `NEXT_PUBLIC_API_URL` | `http://localhost:8080` | Адрес бэкенда, доступный браузеру. Для локальной разработки задавайте в `frontend/.env.local` и перезапускайте Next.js |

Шаблоны настроек находятся в [.env.example](../.env.example),
[backend/.env.example](../backend/.env.example) и [frontend/.env.example](../frontend/.env.example).

При ошибке подключения к БД сравните `DATABASE_URL` с настройками контейнера в
`docker compose ps postgres` и корневом `.env`. При ошибке `origin_not_allowed`
сверьте адрес в браузере с `CLIENT_ORIGIN`. Браузер отправляет разные Origin для
`localhost` и `127.0.0.1`.

## Проверки

Из `backend/` выполните `go test ./...` и `go build ./cmd/server`. Для тестов
хранения профиля и точек задайте `TEST_DATABASE_URL` с адресом отдельной тестовой
PostgreSQL. Тесты применяют миграцию к этой базе. Без переменной они пропускаются.

Из `frontend/` выполните `npm run lint`, `npm test`, `npm run typecheck` и
`npm run build`. Для браузерных тестов установите Chromium командой
`npx playwright install chromium` и запустите `npm run test:e2e`. Playwright запускает
Next.js на порту 3100 и подменяет запросы к API. Для использования уже запущенного
фронтенда задайте `PLAYWRIGHT_BASE_URL`.

Правила разработки и обновления контракта описаны в
[backend/AGENTS.md](../backend/AGENTS.md) и [frontend/AGENTS.md](../frontend/AGENTS.md).
