# Архитектура Uptime App

```mermaid
flowchart LR
    Browser["Браузер"]
    Next["Next.js"]
    API["HTTP API на Go"]
    DB[("PostgreSQL")]
    Files["Каталог аватаров"]

    Browser -->|Страницы и ресурсы| Next
    Browser -->|Запросы к API и изображения| API
    API -->|GORM| DB
    API -->|PNG| Files
```

## Компоненты

| Каталог | Ответственность |
| --- | --- |
| [frontend/app](../frontend/app) | Маршруты `/`, `/login`, `/register` и `/profile` |
| [frontend/features](../frontend/features) | Сессия, защищённый дашборд, профиль и управление точками |
| [frontend/components](../frontend/components) | Общие компоненты загрузки файла и отображения аватара |
| [backend/cmd/server](../backend/cmd/server) | Конфигурация, подключение к БД, миграция и запуск HTTP-сервера |
| [backend/internal/auth](../backend/internal/auth) | CORS для `/api/`, регистрация, вход, сессии, профиль и аватары |
| [backend/internal/monitors](../backend/internal/monitors) | Валидация настроек и операции над точками текущего пользователя |

## Сессия

1. При регистрации или входе сервер выдаёт access JWT на 15 минут и refresh cookie
   на 30 дней. Пароль хранится как bcrypt-хеш, refresh-токен — как SHA-256-хеш.
2. Фронтенд хранит access JWT в памяти и передаёт его в заголовке `Authorization`.
   После перезагрузки он восстанавливает сессию через `POST /api/auth/refresh`.
3. Refresh выдаёт новый access JWT и заменяет refresh-токен. Клиент объединяет
   одновременные запросы на refresh. При ответе `401` защищённый запрос повторяется
   после refresh один раз.
4. Выход отзывает refresh-сессию и очищает cookie. После успешного ответа клиент
   удаляет access JWT из памяти.

Клиент сессии находится в [features/auth/api.ts](../frontend/features/auth/api.ts).

## Хранение данных

При запуске бэкенд проверяет соединение с PostgreSQL и вызывает GORM AutoMigrate для таблиц
`users`, `refresh_sessions` и `monitors`. Список, редактирование и удаление точек ограничены
идентификатором владельца, полученным из JWT.

Аватар перекодируется в PNG. База хранит относительный URL в профиле, а файл лежит в
`AVATAR_DIR`. При замене сервер выдаёт новый URL и после успешного обновления профиля
удаляет предыдущий файл. Для сохранения аватаров между запусками нужен тот же каталог
файлов вместе с базой.
