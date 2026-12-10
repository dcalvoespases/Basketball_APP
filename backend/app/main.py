"""FastAPI application factory. Run: uvicorn app.main:create_app --factory --port 8000"""
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from . import scheduler
from .api import router
from .config import Settings, load_settings
from .db import init_db
from .fetcher import Fetcher
from .sync import Ctx


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or load_settings()
    logging.basicConfig(level=settings.log_level.upper(),
                        format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    init_db(settings.db_path)

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        tasks, fetcher = [], None
        if settings.scheduler_enabled and not settings.offline:
            fetcher = Fetcher(settings.user_agent, settings.min_interval, settings.offline)
            tasks = scheduler.start(Ctx(settings, fetcher, settings.db_path))
        elif settings.offline:
            logging.getLogger("acb").info("ACB_OFFLINE=1: serving stored data only, no network sync")
        yield
        await scheduler.stop(tasks)
        if fetcher:
            await fetcher.aclose()

    app = FastAPI(title="ACB app backend", version="1.0", lifespan=lifespan)
    app.state.settings = settings
    app.state.db_path = settings.db_path
    app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origins, allow_methods=["*"],
                       allow_headers=["*"])
    app.include_router(router)
    return app

