# CloudStorage

Implementation snapshot for the CloudStorage MVP.

## Included
- React + TypeScript frontend with user workspace and admin console routes
- FastAPI backend with auth, users, directories, grants, upload sessions, previews, search, recycle bin, and audit logs
- PostgreSQL + Redis + Celery + Nginx Docker Compose deployment
- Backend pytest coverage for core API flows
- Frontend vitest coverage for top-level route protection and admin navigation

## Next checkpoints
- Add Alembic migrations for production schema management
- Add richer frontend CRUD dialogs and upload UX polish
- Wire Celery preview retry scheduling from API events
