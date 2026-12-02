from __future__ import annotations

from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from .config import get_settings
from .database import Base, SessionLocal, engine
from .routers import backtest as backtest_router
from .routers import daily_review as daily_review_router
from .routers import settings as settings_router
from .routers import trades as trades_router
from .migrate import ensure_schema
from .seed import seed_all

settings = get_settings()


@asynccontextmanager
async def lifespan(_: FastAPI):
    Base.metadata.create_all(bind=engine)
    ensure_schema()
    db = SessionLocal()
    try:
        seed_all(db)
    finally:
        db.close()
    yield


app = FastAPI(title="Trading Journal API", version="1.0.0", lifespan=lifespan)

origins = [o.strip() for o in settings.cors_origins.split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins if origins != ["*"] else ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

uploads_path = Path(settings.uploads_dir)
uploads_path.mkdir(parents=True, exist_ok=True)
(uploads_path / "trades").mkdir(parents=True, exist_ok=True)
(uploads_path / "backtest").mkdir(parents=True, exist_ok=True)
db_path = settings.database_url.replace("sqlite:///", "")
Path(db_path).parent.mkdir(parents=True, exist_ok=True)

app.mount("/uploads", StaticFiles(directory=str(uploads_path)), name="uploads")
app.include_router(trades_router.router)
app.include_router(settings_router.router)
app.include_router(daily_review_router.router)
app.include_router(backtest_router.router)

frontend_dist = Path(settings.frontend_dist)
if frontend_dist.exists():
    assets_dir = frontend_dist / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}")
    async def spa_fallback(full_path: str):  # noqa: ARG001
        index = frontend_dist / "index.html"
        requested = frontend_dist / full_path
        if full_path and requested.is_file():
            return FileResponse(requested)
        if index.exists():
            return FileResponse(index)
        return {"message": "Frontend build missing. Run npm run build in frontend/."}
else:

    @app.get("/")
    async def root():
        return {
            "message": "Trading Journal API is running. Build the frontend to serve the dashboard.",
            "docs": "/docs",
        }
