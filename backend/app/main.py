"""FastAPI entrypoint for MedCBME backend."""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.db.seed import seed_database
from app.db.session import SessionLocal, init_db
from app.routers import admin, auth, student


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Initialize database schema and idempotently seed demo academic/clinical data."""
    settings = get_settings()
    init_db()
    if settings.AUTO_SEED:
        db = SessionLocal()
        try:
            seed_database(db)
        finally:
            db.close()
    yield


def create_app() -> FastAPI:
    """Create and configure the FastAPI application."""
    settings = get_settings()
    app = FastAPI(
        title=settings.APP_NAME,
        version="1.0.0",
        description="Encrypted, ML-assisted clinical diagnostic & NMC CBME academic platform.",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.get("/health", tags=["health"])
    def health() -> dict[str, str]:
        return {"status": "ok", "service": "medcbme-api"}

    @app.get(f"{settings.API_V1_PREFIX}/health", tags=["health"])
    def health_v1() -> dict[str, str]:
        return {"status": "ok", "service": "medcbme-api"}

    app.include_router(auth.router, prefix=settings.API_V1_PREFIX)
    app.include_router(student.router, prefix=settings.API_V1_PREFIX)
    app.include_router(admin.router, prefix=settings.API_V1_PREFIX)

    return app


app = create_app()
