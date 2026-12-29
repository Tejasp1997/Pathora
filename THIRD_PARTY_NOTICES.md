# Third-Party Notices

Journey Studio relies on open-source software and configurable third-party services. Update this document whenever dependencies, fonts, icons, map tile providers, or audio assets are added.

## Map Renderer & Tile Provider

- **MapLibre GL JS** — BSD-3-Clause license (renderer only; no built-in tiles).
- **Map Tile Provider** — Must be configured via `MAP_STYLE_URL` / `VITE_MAP_STYLE_URL`. Ensure the chosen provider's license covers attribution, caching, export/rendering rights, and rate limits before production use. Do **not** scrape public OpenStreetMap standard tile servers.

## Fonts, Icons & Media Assets

- No copyrighted fonts, icons, images, or music assets are bundled in the repository at Milestone 0–1.

## Backend Dependencies (declared in `backend/requirements/`)

- Django 5.2 LTS (BSD-3-Clause)
- Django REST Framework (BSD-2-Clause)
- django-cors-headers (MIT)
- psycopg (LGPL-3.0)
- Celery (BSD-3-Clause)
- Redis-py (MIT)
- Pydantic (MIT)
- pytest (MIT)

## Frontend Dependencies (declared in `frontend/package.json`)

- React 19 (MIT)
- TypeScript (Apache-2.0)
- Vite (MIT)
- Tailwind CSS (MIT)
- Zod (MIT)
