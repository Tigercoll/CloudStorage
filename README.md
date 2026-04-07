# CloudStorage

CloudStorage is a collaborative document cloud for internal teams. This repository contains a React frontend, a FastAPI backend, and Docker Compose deployment for PostgreSQL, Redis, Celery, and Nginx.

## Stack
- Frontend: React, TypeScript, Vite, Ant Design, TanStack Query
- Backend: FastAPI, SQLAlchemy, JWT auth, Celery workers
- Infra: PostgreSQL 16, Redis 7, Docker Compose, Nginx

## Local development

### Backend
```bash
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -e .[dev]
alembic upgrade head
pytest tests -q
uvicorn app.main:app --reload
```

### Frontend
```bash
cd frontend
npm install
npm test
npm run dev
```

## Docker
```bash
docker compose up --build
```

The backend container runs `alembic upgrade head` before starting Uvicorn.

Default admin credentials come from `.env.example`:
- username: `admin`
- password: `Admin123!`

## Implemented backend endpoints
- `/api/v1/auth/*`
- `/api/v1/admin/users`
- `/api/v1/admin/roles`
- `/api/v1/admin/logs`
- `/api/v1/admin/recycle-bin`
- `/api/v1/directories/*`
- `/api/v1/upload-sessions/*`
- `/api/v1/files/*`
- `/api/v1/search`

## Frontend capabilities (MVP)
- File center: folder create, upload, search, preview, download, rename, move, delete
- Preview page: state-aware preview, polling for conversion status, retry action for failed jobs
- Admin console: user management, directory grants, log filtering, recycle restore/purge
