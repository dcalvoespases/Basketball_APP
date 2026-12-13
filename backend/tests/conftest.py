import asyncio
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app import sync
from app.config import load_settings
from app.db import init_db
from app.fetcher import Fetcher
from app.main import create_app

FIX = Path(__file__).parent / "fixtures"


def fixture_text(name: str) -> str:
    return (FIX / name).read_text(encoding="utf-8")


class FakeFetcher(Fetcher):
    """Serves saved fixtures instead of the network (matched by URL substring)."""

    ROUTES = {
        "/equipos/real-madrid-9/estadisticas": "team_stats.html",  # before "/estadisticas" (a game's box score)
        "/estadisticas": "statistics.html",  # before "/partidos/", which also matches its URL
        "clasificacion": "standings.html", "calendario": "calendar.html", "/equipos?": "teams.html",
        "/equipos/real-madrid-9/plantilla": "squad.html", "/equipos/real-madrid-9": "team.html", "/jugadores/": "player.html", "/partidos/": "match.html",
        "feeds.as.com": "feed_as.xml", "mundodeportivo": "feed_other.xml", "noticias-recientes": "sitemap_acb.xml",
    }

    def __init__(self):
        super().__init__("test", 0, offline=False, client=object())  # client unused
        self.requested: list[str] = []

    async def get(self, url, ttl=0, lane=None):
        self.requested.append(url)
        for key, name in self.ROUTES.items():
            if key in url:
                return fixture_text(name)
        raise RuntimeError(f"no fixture for {url}")  # e.g. the other news feeds -> reported, not fatal


@pytest.fixture(autouse=True)
def _env(monkeypatch, tmp_path):
    monkeypatch.setenv("ACB_OFFLINE", "1")
    monkeypatch.setenv("DATABASE_PATH", str(tmp_path / "test.db"))


@pytest.fixture
def settings():
    return load_settings()


@pytest.fixture
def ctx(settings):
    init_db(settings.db_path)
    return sync.Ctx(settings, FakeFetcher(), settings.db_path)


@pytest.fixture
def seeded(ctx):
    """DB filled through the real sync functions from saved fixtures."""
    async def go():
        await sync.sync_standings(ctx)
        await sync.sync_calendar(ctx)
        await sync.sync_teams_list(ctx)
        await sync.sync_team(ctx, 4476)           # Real Madrid roster (fixture)
        await sync.sync_player(ctx, 20201774)     # season stats incl. plus/minus
        await sync.sync_match(ctx, 105375)        # finished match: box score + shots + events
        await sync.sync_news(ctx)
    asyncio.run(go())
    return ctx


@pytest.fixture
def client(seeded):
    app = create_app(seeded.settings)
    with TestClient(app) as c:  # offline -> lifespan starts no background tasks
        yield c
