<<<<<<< HEAD
# Journey Studio

Privacy-first Google Maps Timeline visualizer and journey studio.

> **Product note:** Journey Studio is an independent tool and is not an official Google product or endorsed by Google. "Google Maps Timeline" is used descriptively to identify compatible user-provided export files.

## Architecture

- **Hybrid processing:** Files are validated and parsed locally in the browser using a Web Worker before any optional server upload.
- **Canonical timeline schema (`1.0`):** Shared contract across the TypeScript frontend parser and Python backend parser.
- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS, MapLibre GL JS (tile provider configurable via `.env`).
- **Backend:** Django 5.2 LTS, Django REST Framework, PostgreSQL, Celery, Redis.
- **Rendering (upcoming milestones):** Isolated Playwright + Chromium + FFmpeg worker queue.

See [`timeline.md`](./timeline.md) for the authoritative product requirements and technical specification, and [`docs/`](./docs/) for architecture notes and ADRs.

## Repository Layout

```text
journey-studio/
├── frontend/                  # React + TypeScript + Vite app & browser parser/worker
├── backend/                   # Django 5.2 LTS API, canonical parser & health endpoints
│   ├── config/                # Settings (base/dev/test/prod), urls, celery, wsgi, asgi
│   ├── apps/
│   │   ├── accounts/          # Custom UUID User model
│   │   ├── core/              # Health endpoints (/health/live/, /health/ready/)
│   │   └── timeline/          # Canonical parser package (pure Python core + tests)
│   └── requirements/          # Pinned base & dev dependencies
├── fixtures/                  # Synthetic/sanitized Timeline JSON test fixtures (no real GPS)
├── deployment/                # Docker Compose (Postgres, Redis, API, workers, frontend)
├── docs/                      # Architecture, parser rules, and ADRs
├── .env.example
└── timeline.md
```

## Quick Start (Local Development)

### 1. Environment Variables

Copy `.env.example` to `.env` and fill in values (never commit `.env`):

```powershell
Copy-Item .env.example .env
```

### 2. Backend

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements\dev.txt
python manage.py migrate
python manage.py runserver
```

Health checks:
- `GET http://localhost:8000/health/live/`
- `GET http://localhost:8000/health/ready/`

Run backend parser unit tests (works with Python stdlib `unittest` as well as `pytest`):

```powershell
python -m unittest discover -s backend/apps/timeline/tests -v
```

### 3. Frontend

```powershell
cd frontend
npm install
npm run dev
```

Run frontend parser unit tests:

```powershell
node --test frontend/src/features/upload/parser/__tests__/*.test.ts
```

### 4. Docker Compose (PostgreSQL, Redis, API, Workers, Frontend)

```powershell
docker compose -f deployment/docker-compose.yml up --build
```

## Privacy & Security Baseline

- Selecting a file **never** automatically uploads it to a server.
- No raw GPS coordinates are logged, sent to analytics, or placed in URLs.
- Synthetic/sanitized fixtures only are stored in `fixtures/`.
- All future database schema changes use Django migrations.
=======
# Pathora
Turn your location history into beautiful maps, animated memories, and cinematic travel video
>>>>>>> c7fdbfb2fbd46fba4b5b3a237f1c61083fe2af87
