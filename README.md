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
