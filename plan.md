# CloudStorage

Implementation snapshot for the CloudStorage MVP.

## Included
- React + TypeScript frontend with user workspace and admin console routes
- File center interactions: create folder, upload (single-part via upload-session API), search, preview, download, rename, move, delete
- Admin console interactions: user create/edit/reset password, directory grants create/delete, log filters, recycle restore/purge
- FastAPI backend with auth, users, directories, grants, upload sessions, previews, search, recycle bin, and audit logs
- Preview async pipeline wired from API events to Celery task enqueue
- Search supports optional tag filtering
- Recycle purge removes persisted storage artifacts for file/directories in deleted scope
- Directory rename/move updates descendant path caches
- Alembic baseline migration chain (`alembic.ini`, `alembic/env.py`, initial revision)
- PostgreSQL + Redis + Celery + Nginx Docker Compose deployment with startup migration command
- Backend pytest coverage for core API flows and key gap closures
- Frontend vitest coverage for route protection/admin navigation plus preview interaction behavior

## Remaining checkpoints
- Add chunked multi-part upload UI (current UI uses single-part path through upload-session API)
- Add broader frontend tests for file center/admin flows (current tests cover routing + preview)
- Add E2E scenario tests for end-to-end acceptance flows

## Current delivery status (2026-04-08)

### Completed
- Backend core capabilities are in place:
  - auth / login / current user
  - admin user management
  - directory tree / child listing / move / rename / soft delete
  - directory grants and permission inheritance flow
  - upload session API / file metadata / download / move / delete
  - preview status query / preview retry / async preview task enqueue
  - search / audit logs / recycle bin restore and purge
- Data and deployment foundation are in place:
  - PostgreSQL schema migration baseline via Alembic
  - Redis + Celery preview pipeline wiring
  - Docker Compose skeleton for web / backend / worker / postgres / redis
- Frontend core pages are implemented:
  - login page
  - file center
  - preview page
  - admin pages: users / permissions / logs / recycle bin
- Frontend UI has been upgraded to the enterprise Chinese style:
  - main user-facing pages converted to Chinese
  - admin console redesigned in Chinese
  - shared enterprise-style page components added
- Automated verification currently passes:
  - `npm test` passed on 2026-04-08
  - `npm run build` passed on 2026-04-08

### Not completed / still pending
- Chunked multi-part upload UX is not fully delivered yet:
  - backend upload-session flow exists
  - current frontend still mainly uses the single-file happy path
- Frontend test coverage is still incomplete:
  - file center interaction coverage is not broad enough
  - admin flow coverage is not broad enough
- End-to-end acceptance tests are still missing
- Frontend engineering polish is still pending:
  - route lazy loading / bundle splitting not done yet
  - chunk size warning still exists in production build output
  - React Router future flag warnings still appear in tests
- Deployment acceptance is not fully closed:
  - production-style Docker Compose full-cycle validation still needs another round of confirmation
