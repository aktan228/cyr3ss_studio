# CYR3S Studio — API Contract & Architecture Specification

**Status:** Approved & Active (v1.2.0)
**Backend Lead:** CYR3S Backend Team
**Last Updated:** 2026-11-15

---

## 1. Архитектура взаимодействия (Architecture)

```
[ Browser / Client ]
        │
        ├─ (Main 3D Site: / or /index.html)
        ├─ (Admin Panel:  /studio-panel-2026.html)
        │
        ├─ (Local Dev : 5173 via Vite Proxy /api) ───┐
        │                                            │
        └─ (Production : 8080 via Nginx Reverse Proxy)
                      │
                      ▼
               [ Nginx (web) ]
                      │  proxy_pass: /api/ -> http://backend:5000/api/
                      ▼
         [ Node.js API (backend:5000) ]
                      │
          ┌───────────┼───────────┐
          ▼           ▼           ▼
   [ JSON Storage ] [ Auth / JWT ] [ Telegram Bot ]
   (leads, projects) (bcryptjs)     (Instant Alerts)
```

- **Production:** Вся входящая статика и запросы к `/api/*` проходят через единую точку входа — **Nginx** (порт `8080`). Порт бэкенда `5000` закрыт от внешней сети и доступен только внутри изолированной docker-сети `cyr3s-network`.
- **Local Development:** Фронтенд запускается через Vite (`npm run dev` на `localhost:5173`), который автоматически проксирует все вызовы `/api/*` на `http://localhost:5000`.

---

## 2. Спецификация активных эндпоинтов (Endpoints)

### 2.1. Публичные эндпоинты (Public)

#### GET `/api/health`
- **Описание:** Проверка доступности, времени непрерывной работы и версии серверного ядра.
- **Rate Limit:** 300 req / 15 min

#### GET `/api/projects`
- **Описание:** Список всех 4 направлений/астероидов студии для кнопки `EXPLORE`.

#### GET `/api/projects/:idOrNumber`
- **Описание:** Получение деталей конкретного астероида (например, `/api/projects/1` или `/api/projects/ice-labs-experimental`).

#### POST `/api/contact`
- **Описание:** Приём и валидация коммерческих заявок, персистентное сохранение и отправка Telegram-уведомлений.
- **Rate Limit:** 10 submissions / 15 min per IP.
- **Payload:** `{ "name": "Alex", "company": "Studio", "email": "alex@studio.io", "message": "Inquiry text", "budget": "$10k" }`

---

The CONTACT dialog submits optional `name` (80 characters) and `company` (120),
required `email` (254) and `message` (5–5000 trimmed characters). Optional `budget`
is limited to 100 characters. Invalid fields return 400 with `field`, throttling
returns 429, and storage failure returns 503. Success is 201 with `success: true`
and a unique `ticketId`; only then does the form clear its draft.

Contact and admin share `leads.json` in `LEADS_DATA_DIR` (default `server/data`).
New messages have status `new`; the admin panel lists them via
`GET /api/admin/messages` (`/leads` alias), including Company in search and details.
Existing messages without a status are treated as `new`.

### 2.2. Аутентификация (Auth)

#### POST `/api/auth/login`
- **Описание:** Авторизация администратора, выдача JWT токена.
- **Rate Limit:** 10 attempts / 15 min.
- **Request Body:**
  ```json
  {
    "email": "admin@cyr3s.com",
    "password": "admin"
  }
  ```
- **Response `200 OK`:**
  ```json
  {
    "success": true,
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "user": {
      "email": "admin@cyr3s.com",
      "role": "admin"
    }
  }
  ```

#### GET `/api/auth/me`
- **Headers:** `Authorization: Bearer <token>`
- **Response `200 OK`:** Информация о текущей сессии администратора.

---

### 2.3. Панель управления (Admin Protected: `Authorization: Bearer <token>`)

#### GET `/api/admin/stats`
- **Описание:** Статистика системы: аптайм, количество заявок (всего, новые, прочитанные, архивированные), использование памяти Node.js, статус Telegram.

#### GET `/api/admin/leads?status=new&search=alex`
- **Описание:** Список входящих заявок с поддержкой фильтрации по статусу (`new`, `read`, `archived`) и поисковой строки.

#### PATCH `/api/admin/leads/:ticketId`
- **Описание:** Обновление статуса заявки (`new` -> `read` / `archived`) или внутренних заметок.
- **Payload:** `{ "status": "read" }`

#### DELETE `/api/admin/leads/:ticketId`
- **Описание:** Удаление заявки из базы.

#### GET `/api/admin/projects`
- **Описание:** Полный список проектов для управления в админ-панели.

#### PUT `/api/admin/projects/:idOrNumber`
- **Описание:** Обновление контента астероида (title, category, tagline, description, techStack, status). Сохраняется персистентно в `server/data/projects.json`.

#### POST `/api/admin/test-telegram`
- **Описание:** Отправка тестового уведомления в Telegram-чат для проверки валидности токенов в `.env`.

---

## 3. Как расширять API (Developer Guide)

Чтобы добавить новый модуль (например, загрузка файлов или блог):
1. **В бэкенде:**
   - Создайте роутер в `server/src/routers/yourRouter.js`.
   - Если требуется авторизация — добавьте middleware `requireAdmin`.
   - Подключите роутер в `server/src/index.js`: `app.use('/api/your-module', yourRouter)`.
2. **В API-клиенте админки:**
   - Добавьте функцию в `src/admin/adminApi.js`:
     ```javascript
     export async function getCustomData() {
       return request('/your-module')
     }
     ```
3. **В тестах:**
   - Добавьте проверку в `server/tests/api.test.js` и запустите `npm test`.
