# CYR3S Studio — API Contract & Architecture Specification

**Status:** Approved & Active (v1.1.0)  
**Backend Lead:** CYR3S Backend Team  
**Last Updated:** 2026-10-24  

---

## 1. Архитектура взаимодействия (Architecture)

```
[ Browser / Client ]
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
          ┌───────────┴───────────┐
          ▼                       ▼
   [ JSON Storage ]       [ Telegram Bot ]
    (leads.json)          (Instant Alerts)
```

- **Production:** Вся входящая статика и запросы к `/api/*` проходят через единую точку входа — **Nginx** (порт `8080`). Порт бэкенда `5000` закрыт от внешней сети и доступен только внутри изолированной docker-сети `cyr3s-network`.
- **Local Development:** Фронтенд запускается через Vite (`npm run dev` на `localhost:5173`), который автоматически проксирует все вызовы `/api/*` на `http://localhost:5000`. CORS настроен для прозрачной работы.

---

## 2. Спецификация активных эндпоинтов (Active Endpoints)

### 2.1. System Health Check
Проверка доступности, времени непрерывной работы и версии серверного ядра.

- **Method:** `GET`
- **Route:** `/api/health`
- **Rate Limit:** 200 req / 15 min

#### Response: `200 OK`
```json
{
  "status": "healthy",
  "service": "cyr3s-backend",
  "version": "1.1.0",
  "timestamp": "2026-10-24T15:20:00.000Z",
  "uptime": 128,
  "environment": "production"
}
```

---

### 2.2. Projects & Asteroids Catalog (Для кнопки EXPLORE)
Возвращает каталог направлений/проектов, привязанных к 4 астероидам в сцене.

- **Method:** `GET`
- **Routes:** 
  - `GET /api/projects` — список всех 4 направлений.
  - `GET /api/projects/:idOrNumber` — детальная информация по номеру (1, 2, 3, 4) или ID (`asteroid-01`).

#### Response: `200 OK`
```json
{
  "success": true,
  "data": {
    "id": "ai-autonomous-systems",
    "asteroidNumber": 1,
    "code": "ASTEROID 01",
    "title": "Autonomous Systems & AI Infrastructure",
    "category": "Artificial Intelligence",
    "tagline": "Self-governing agentic workflows and neural backend pipelines.",
    "description": "We architect and deploy autonomous digital agents and neural pipelines.",
    "techStack": ["Python", "FastAPI", "PyTorch", "Redis", "PostgreSQL"],
    "metrics": {
      "latency": "< 45ms",
      "uptime": "99.98%"
    },
    "status": "active"
  }
}
```

---

### 2.3. Приём заявок клиентов (Contact & Lead Intake)
Приём и валидация коммерческих заявок, сохранение в хранилище и отправка уведомлений.

- **Method:** `POST`
- **Route:** `/api/contact`
- **Rate Limit:** 10 submissions / 15 min per IP (Anti-Spam)
- **Headers:** `Content-Type: application/json`

The CONTACT dialog submits `name` (optional, up to 80 characters), `email`
(required, up to 254 characters), and `message` (required, 5–5000 trimmed
characters). The API also accepts optional `budget` (up to 100 characters).
Field types and limits are checked on the server. Invalid input returns 400
with `field`; the rate limit returns 429; a storage failure returns 503 without
claiming that the message was received. The UI retains input after failure and
only clears it after a successful response with a ticket ID.

The redesigned globe form additionally submits optional `company` (up to 120
trimmed characters), retained in the saved lead and optional notification.

#### Request Body:
```json
{
  "name": "Alex",
  "email": "alex@studio.io",
  "message": "We need an interactive 3D WebGL website",
  "budget": "$10k - $25k"
}
```

#### Response: `201 Created`
```json
{
  "success": true,
  "message": "Заявка успешно принята",
  "ticketId": "CYR-482829",
  "timestamp": "2026-10-24T15:08:02.829Z"
}
```

#### Response: `400 Bad Request` (Ошибки валидации)
```json
{
  "error": "Укажите корректный email адрес",
  "field": "email",
  "status": 400
}
```

---

## 3. Серверные сервисы

1. **Storage (`server/src/services/storage.js`):**
   - Все заявки персистентно сохраняются в `server/data/leads.json`.
   - Заявки не теряются при перезапусках сервера.
2. **Telegram Notifications (`server/src/services/telegram.js`):**
   - При наличии `TELEGRAM_BOT_TOKEN` и `TELEGRAM_CHAT_ID` в `.env` отправляет красивое Markdown-уведомление в командный чат.
   - Если переменные не заданы, аккуратно логирует заявку в консоль без сбоев.
3. **Rate Limiting (`express-rate-limit`):**
   - Защита от спамеров и ботов (10 заявок в 15 минут с одного IP).

---

## 4. Автоматизированные тесты (Automated Tests)

В проект включен встроенный тестовый сьют:
```bash
cd server
npm test
```
Покрывает проверку:
- `GET /api/health`
- `GET /api/projects`
- `GET /api/projects/:id`
- Валидацию некорректных данных на `POST /api/contact`
- Успешное создание заявки и генерацию `ticketId`.
