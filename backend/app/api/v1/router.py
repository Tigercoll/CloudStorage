from fastapi import APIRouter

from app.api.v1 import admin, auth, directories, files, search

api_router = APIRouter(prefix="/api/v1")
api_router.include_router(auth.router)
api_router.include_router(admin.router)
api_router.include_router(directories.router)
api_router.include_router(files.router)
api_router.include_router(search.router)
