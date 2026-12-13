"""Configuration, read only from environment variables (see .env.example)."""
import os
from dataclasses import dataclass
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent


def _bool(name: str, default: bool) -> bool:
    return os.getenv(name, "1" if default else "0").strip().lower() in ("1", "true", "yes", "on")


def _num(name: str, default: float) -> float:
    try:
        return float(os.getenv(name, default))
    except ValueError:
        return float(default)


@dataclass(frozen=True)
class Settings:
    offline: bool
    scheduler_enabled: bool
    edition_id: int
    db_path: Path
    user_agent: str
    min_interval: float
    league_seconds: float
    teams_seconds: float
    players_seconds: float
    news_seconds: float
    live_seconds: float
    live_idle_seconds: float
    live_min_interval: float
    backfill_seconds: float
    push_seconds: float
    cors_origins: list[str]
    default_lang: str
    injury_window_days: int
    expo_push_url: str
    log_level: str
    frontend_dir: Path
    app_key: str = ""  # when set, /api/v1 (except /health) needs the X-App-Key header
    google_client_id: str = ""  # Google Calendar (optional): OAuth "Web application" client
    google_client_secret: str = ""
    public_url: str = ""  # https address of this server, for the Google sign-in return address


def load_settings() -> Settings:
    db = Path(os.getenv("DATABASE_PATH", "data/acb.db"))
    return Settings(
        offline=_bool("ACB_OFFLINE", False),
        scheduler_enabled=_bool("SCHEDULER_ENABLED", True),
        edition_id=int(_num("ACB_EDITION_ID", 91)),
        db_path=db if db.is_absolute() else BACKEND_DIR / db,
        user_agent=os.getenv(
            "ACB_USER_AGENT",
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
            "(KHTML, like Gecko) Chrome/124.0 Safari/537.36",
        ),
        min_interval=_num("ACB_MIN_INTERVAL_SECONDS", 2.0),
        league_seconds=_num("SYNC_LEAGUE_SECONDS", 900),
        teams_seconds=_num("SYNC_TEAMS_SECONDS", 21600),
        players_seconds=_num("SYNC_PLAYERS_SECONDS", 43200),
        news_seconds=_num("SYNC_NEWS_SECONDS", 600),
        live_seconds=_num("LIVE_POLL_SECONDS", 5),
        live_idle_seconds=_num("LIVE_IDLE_SECONDS", 30),
        live_min_interval=_num("ACB_LIVE_MIN_INTERVAL_SECONDS", 0.5),
        backfill_seconds=_num("BACKFILL_CHECK_SECONDS", 60),
        push_seconds=_num("PUSH_CHECK_SECONDS", 30),
        cors_origins=[o.strip() for o in os.getenv("CORS_ORIGINS", "*").split(",") if o.strip()],
        default_lang=os.getenv("DEFAULT_LANG", "en"),
        injury_window_days=int(_num("INJURY_WINDOW_DAYS", 30)),
        expo_push_url=os.getenv("EXPO_PUSH_URL", "https://exp.host/--/api/v2/push/send"),
        log_level=os.getenv("LOG_LEVEL", "INFO"),
        frontend_dir=Path(os.getenv("FRONTEND_DIR", str(BACKEND_DIR.parent / "frontend" / "dist"))),
        app_key=os.getenv("APP_KEY", "").strip(),
        google_client_id=os.getenv("GOOGLE_CLIENT_ID", "").strip(),
        google_client_secret=os.getenv("GOOGLE_CLIENT_SECRET", "").strip(),
        public_url=os.getenv("PUBLIC_URL", "").strip().rstrip("/"),
    )
