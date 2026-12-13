# CYR3S Studio

Основная рабочая папка: C:\Users\lulu\Documents\Projects\cyr3s.
Актуальная версия перенесена из cyr3s_com_sec 2026-10-14: загрузчик координат, затмение, интерактивная домашняя планета с C3 и скролл-маршрут к концепту NEXUS.


Runtime: src/main.js (JavaScript), Three.js 0.170.0, Vite 6.4.4. Реальные кейсы и финальная социальная сцена пока не подключены. Существующие Blender-модели и дизайн-материалы сохранены в assets/, design/, tools/ и public/models/. История перенесённой версии — docs/cyr3s_com_sec-history.md.

Предыдущий runtime и заменённые файлы сохранены в локальной .migration-backups/ (исключена из Git и Docker).

Interactive 3D Web Experience built with Three.js, GSAP, and Vite.

## Quick Start (Local Development)


```bash
npm install
npm run dev
```

The app will be available at `http://localhost:5173/`.

The CONTACT button opens the responsive contact form. For local message delivery,
start the existing backend in a second terminal:

```bash
cd server
npm install
npm run dev
```

Vite proxies `/api` to port 5000. The backend stores messages in `server/data/leads.json`.
An optional `LEADS_DATA_DIR` changes the storage directory (useful for isolated QA).
Telegram notifications require `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID`;
without them, messages are saved locally. Keep the data directory writable and
persistent when deploying. A static frontend alone cannot receive messages.

## Admin panel

Open `/studio-panel-2026.html` (or `/studio-panel-2026/messages` for Incoming Leads).
Start both Vite and the backend as above. Contact submissions appear in Incoming
Leads with name, company, email, message, date and status. Search includes Company;
read/archive actions are saved in the same persistent storage as the form.
Existing leads are preserved; records without a status are shown as new.

For local development, the branch defaults are `admin@cyr3s.com` / `admin`.
Configure `ADMIN_EMAIL`, `ADMIN_PASSWORD` (or `ADMIN_PASSWORD_HASH`) and `JWT_SECRET`
in `server/.env` before starting the backend. For Docker Compose these values
come from the root `.env` or shell environment. Use your own credentials and
secret for deployment.

Run `npm --prefix server test` for isolated API tests (temporary data, Telegram
disabled). The Nginx header check requires a deployed `TEST_URL`.

## Production Build

```bash
npm run build
npm run preview
```

## Docker

Build and run using Docker Compose:

```bash
docker compose up --build
```

Or standalone Docker:

```bash
docker build -t cyr3s-studio .
docker run -p 8080:80 cyr3s-studio
```

The app will be served via Nginx at `http://localhost:8080/`.
