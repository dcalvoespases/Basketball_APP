"""FastAPI application factory. Run: uvicorn app.main:create_app --factory --port 8000"""
import hashlib
import hmac
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, Response
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.staticfiles import StaticFiles

from . import scheduler
from .api import router
from .config import Settings, load_settings
from .db import init_db
from .fetcher import Fetcher
from .sync import Ctx, LiveFeed


class WebApp(StaticFiles):
    """Serves the exported web frontend: unknown paths fall back to index.html (client-side routes)."""

    async def get_response(self, path, scope):
        if path.replace("\\", "/").startswith("api/"):
            raise HTTPException(404)
        try:
            resp = await super().get_response(path, scope)
        except HTTPException as e:
            if e.status_code != 404:
                raise
            resp = await super().get_response("index.html", scope)
        # Files under _expo/ and assets/ carry a content hash in their name; index.html must stay fresh.
        hashed = path.replace("\\", "/").startswith(("_expo/", "assets/"))  # Windows paths use backslashes
        resp.headers["Cache-Control"] = "public, max-age=31536000, immutable" if hashed else "no-cache"
        return resp


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or load_settings()
    logging.basicConfig(level=settings.log_level.upper(),
                        format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    init_db(settings.db_path)

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        tasks, fetcher = [], None
        if settings.scheduler_enabled and not settings.offline:
            fetcher = Fetcher(settings.user_agent, settings.min_interval, settings.offline,
                              lanes={"live": settings.live_min_interval})
            tasks = scheduler.start(Ctx(settings, fetcher, settings.db_path, live=app.state.live))
        elif settings.offline:
            logging.getLogger("acb").info("ACB_OFFLINE=1: serving stored data only, no network sync")
        yield
        await scheduler.stop(tasks)
        if fetcher:
            await fetcher.aclose()

    app = FastAPI(title="ACB app backend", version="1.0", lifespan=lifespan)
    app.state.settings = settings
    app.state.live = LiveFeed()  # shared by the live sync (bumps it) and /live/wait (waits on it)
    app.state.db_path = settings.db_path
    @app.middleware("http")
    async def conditional_get(request: Request, call_next):
        """ETag on every API answer: a phone that already has the current data gets a 304 with no body."""
        response = await call_next(request)
        path = request.url.path
        if request.method != "GET" or response.status_code != 200 or not path.startswith("/api/") or path.startswith("/api/live/"):
            return response
        body = b"".join([chunk async for chunk in response.body_iterator])
        tag = f'"{hashlib.sha1(body).hexdigest()[:20]}"'
        extra = {"ETag": tag, "Cache-Control": "no-cache"}
        if request.headers.get("if-none-match") == tag:
            return Response(status_code=304, headers=extra)
        headers = {k: v for k, v in response.headers.items() if k.lower() != "content-length"}
        return Response(content=body, status_code=200, headers={**headers, **extra})

    if settings.app_key:  # a server reachable from the internet: only apps built with the key may use the API
        key = settings.app_key.encode()

        @app.middleware("http")
        async def require_app_key(request: Request, call_next):
            path = request.url.path
            if (path.startswith("/api/") and path != "/api/health"
                    and request.method != "OPTIONS"
                    and not hmac.compare_digest(request.headers.get("x-app-key", "").encode(), key)):
                return JSONResponse({"detail": "missing or wrong X-App-Key header"}, status_code=401)
            return await call_next(request)

    app.add_middleware(GZipMiddleware, minimum_size=1024)  # player pages carry every shot; matches are ~200 KB
    app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origins, allow_methods=["*"],
                       allow_headers=["*"], expose_headers=["ETag"])
    app.include_router(router)
    if (settings.frontend_dir / "index.html").is_file():  # optional: only when the web build exists
        app.mount("/", WebApp(directory=settings.frontend_dir), name="web")
    return app

