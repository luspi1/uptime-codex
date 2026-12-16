# HTTP API Uptime App

Локальный адрес API — `http://localhost:8080`. Схемы запросов и ответов доступны в
[OpenAPI 3.0](../backend/docs/openapi.json) и [ReDoc](../backend/docs/redoc.html).
При запущенном бэкенде Swagger UI открывается по адресу
<http://localhost:8080/swagger/index.html>, а контракт доступен по `GET /swagger/openapi.json`.

## Маршруты

Для маршрутов с JWT передавайте заголовок `Authorization: Bearer <JWT>`.

| Метод | Путь | Доступ | Успешный ответ |
| --- | --- | --- | --- |
| GET | `/` | Публичный | `200`, текст `Backend is ready.` |
| POST | `/api/auth/register` | Публичный | `201`, пользователь и access JWT |
| POST | `/api/auth/login` | Публичный | `200`, пользователь и access JWT |
| POST | `/api/auth/refresh` | Refresh cookie | `200`, пользователь и новый access JWT |
| POST | `/api/auth/logout` | Refresh cookie при наличии | `204`, cookie очищена |
| GET | `/api/auth/me` | JWT | `200`, профиль |
| PATCH | `/api/auth/me` | JWT | `200`, обновлённый профиль |
| GET | `/api/auth/avatars/{filename}` | Публичный | `200`, изображение PNG |
| GET | `/api/monitors` | JWT | `200`, массив точек текущего пользователя |
| POST | `/api/monitors` | JWT | `201`, созданная точка |
| PUT | `/api/monitors/{id}` | JWT | `200`, точка с обновлёнными настройками |
| DELETE | `/api/monitors/{id}` | JWT | `204`, пустое тело |

## Авторизация и профиль

Регистрация и вход принимают JSON с полями `email` и `password`. Сервер приводит email
к нижнему регистру и принимает пароль длиной от 8 до 72 байт. Пример ответа при входе.

```json
{
  "user": {"id": 1, "email": "user@example.com", "name": "", "avatar_url": ""},
  "access_token": "<JWT>",
  "token_type": "Bearer",
  "expires_in": 900
}
```

Регистрация, вход и refresh устанавливают `refresh_token` через `Set-Cookie`.
Это cookie с атрибутами `HttpOnly`, `SameSite=Lax` и путём `/api/auth`. Для браузерных
вызовов используйте `credentials: "include"`. Если запрос к `/api/` содержит заголовок
`Origin`, его значение должно совпасть с `CLIENT_ORIGIN`.

`GET /api/auth/me` и `PATCH /api/auth/me` возвращают тот же объект пользователя,
который при входе вложен в `user`. Форматы изменения имени и загрузки аватара описаны
в [документации профиля](profile.md).

## Пример создания точки

В запущенном приложении войдите через Swagger UI с уже зарегистрированным пользователем
и скопируйте `access_token` из ответа `POST /api/auth/login`. В PowerShell выполните запрос
и выведите список точек.

```powershell
$uptimeToken = Read-Host 'Access JWT'
$uptimeHeaders = @{ Authorization = "Bearer $uptimeToken" }
$uptimeMonitor = @{
    url = 'https://example.com'
    interval_minutes = 5
} | ConvertTo-Json

Invoke-RestMethod -Method Post -Uri 'http://localhost:8080/api/monitors' `
    -Headers $uptimeHeaders -ContentType 'application/json' -Body $uptimeMonitor
Invoke-RestMethod -Method Get -Uri 'http://localhost:8080/api/monitors' `
    -Headers $uptimeHeaders
```

Для изменения точки передайте тот же набор полей методом `PUT` по адресу
`/api/monitors/{id}`. Схема записи и правила валидации приведены в
[описании точек мониторинга](monitoring-points.md).

## Ошибки

Ошибки прикладных обработчиков обычно возвращаются в JSON.

```json
{"error":{"code":"invalid_request","message":"Invalid JSON body"}}
```

| Статус | Код | Когда возникает |
| --- | --- | --- |
| `400` | `invalid_request` | Ошибка разбора или валидации запроса |
| `400` | `invalid_avatar` | Отсутствующий, неподдерживаемый или некорректный файл аватара |
| `401` | `invalid_credentials` | Неверный email или пароль при входе |
| `401` | `invalid_token` | Отсутствующий, просроченный или недействительный токен |
| `403` | `origin_not_allowed` | Значение `Origin` отличается от настроенного |
| `404` | `monitor_not_found` | Точка отсутствует или принадлежит другому пользователю |
| `409` | `email_taken` | Email уже зарегистрирован |
| `413` | `avatar_too_large` | Превышен лимит загрузки аватара |
| `500` | `internal_error` | Внутренняя ошибка сервера |

Если файл аватара отсутствует или имя не соответствует формату, сервер возвращает
текстовый `404`. Список статусов для каждой операции указан в OpenAPI.
