"""SQLite access: one short-lived connection per call (WAL), schema with indexes."""
import sqlite3
from contextlib import contextmanager
from pathlib import Path

SCHEMA = """
CREATE TABLE IF NOT EXISTS teams (
  id INTEGER PRIMARY KEY, club_id INTEGER, slug TEXT, name TEXT, short_name TEXT, abbr TEXT,
  color TEXT, text_color TEXT, logo TEXT, logo_alt TEXT,
  stadium_name TEXT, stadium_address TEXT, stadium_capacity INTEGER, stadium_photo TEXT,
  founded INTEGER, web_url TEXT, ticketing_url TEXT, social_json TEXT,
  roster_synced_at TEXT, updated_at TEXT
);
CREATE TABLE IF NOT EXISTS standings (
  team_id INTEGER PRIMARY KEY, position INTEGER, played INTEGER, wins INTEGER, losses INTEGER,
  points_for INTEGER, points_against INTEGER, plus_minus INTEGER,
  home_wins INTEGER, home_losses INTEGER, away_wins INTEGER, away_losses INTEGER,
  streak_type TEXT, streak_count INTEGER, updated_at TEXT
);
CREATE TABLE IF NOT EXISTS matches (
  id INTEGER PRIMARY KEY, round INTEGER, home_id INTEGER, away_id INTEGER,
  home_score INTEGER, away_score INTEGER, start_utc TEXT, status TEXT, quarter INTEGER,
  time_left TEXT, quarter_scores_json TEXT, slug TEXT,
  details_synced INTEGER NOT NULL DEFAULT 0, updated_at TEXT, boxscore_json TEXT, counters_json TEXT
);
CREATE INDEX IF NOT EXISTS ix_matches_start ON matches(start_utc);
CREATE INDEX IF NOT EXISTS ix_matches_round ON matches(round);
CREATE INDEX IF NOT EXISTS ix_matches_home ON matches(home_id);
CREATE INDEX IF NOT EXISTS ix_matches_away ON matches(away_id);
CREATE INDEX IF NOT EXISTS ix_matches_status ON matches(status, details_synced);
CREATE TABLE IF NOT EXISTS players (
  id INTEGER PRIMARY KEY, team_id INTEGER, name TEXT, first_name TEXT, last_name TEXT,
  number TEXT, position_raw TEXT, photo TEXT, photo_transparent TEXT,
  bio_json TEXT, stats_json TEXT, stats_synced_at TEXT, updated_at TEXT,
  left_team_id INTEGER, left_at TEXT
);
CREATE INDEX IF NOT EXISTS ix_players_team ON players(team_id);
CREATE TABLE IF NOT EXISTS player_games (
  match_id INTEGER NOT NULL, player_id INTEGER NOT NULL, team_id INTEGER,
  minutes TEXT, points INTEGER, rebounds INTEGER, assists INTEGER, fouls INTEGER,
  plus_minus INTEGER, valuation INTEGER,
  fgm INTEGER, fga INTEGER, tpm INTEGER, tpa INTEGER, twm INTEGER, twa INTEGER,
  shot_points INTEGER, quarters_json TEXT,
  PRIMARY KEY (match_id, player_id)
);
CREATE INDEX IF NOT EXISTS ix_pg_player ON player_games(player_id);
CREATE TABLE IF NOT EXISTS shots (
  match_id INTEGER NOT NULL, shot_id INTEGER NOT NULL, player_id INTEGER, team_id INTEGER,
  x INTEGER, y INTEGER, made INTEGER, points INTEGER, quarter INTEGER, minute INTEGER,
  second INTEGER, play_type INTEGER, is_dunk INTEGER, zone TEXT,
  PRIMARY KEY (match_id, shot_id)
);
CREATE INDEX IF NOT EXISTS ix_shots_player ON shots(player_id);
CREATE INDEX IF NOT EXISTS ix_shots_team ON shots(team_id);
CREATE TABLE IF NOT EXISTS news (
  id INTEGER PRIMARY KEY AUTOINCREMENT, link TEXT NOT NULL UNIQUE, title TEXT NOT NULL,
  published_at TEXT, source TEXT, image TEXT, category TEXT NOT NULL DEFAULT 'general',
  recovery INTEGER NOT NULL DEFAULT 0, player_id INTEGER, created_at TEXT
);
CREATE INDEX IF NOT EXISTS ix_news_pub ON news(published_at DESC);
CREATE INDEX IF NOT EXISTS ix_news_cat ON news(category, published_at DESC);
CREATE INDEX IF NOT EXISTS ix_news_player ON news(player_id, published_at DESC);
CREATE TABLE IF NOT EXISTS news_teams (
  news_id INTEGER NOT NULL, team_id INTEGER NOT NULL, PRIMARY KEY (news_id, team_id)
);
CREATE INDEX IF NOT EXISTS ix_news_teams_team ON news_teams(team_id, news_id);
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT, key TEXT NOT NULL UNIQUE, type TEXT NOT NULL,
  match_id INTEGER, team_id INTEGER, player_id INTEGER, data_json TEXT,
  created_at TEXT NOT NULL, notified INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS ix_events_team ON events(team_id, id);
CREATE INDEX IF NOT EXISTS ix_events_match ON events(match_id, id);
CREATE INDEX IF NOT EXISTS ix_events_pending ON events(notified, id);
CREATE TABLE IF NOT EXISTS push_registrations (
  token TEXT PRIMARY KEY, favorite_team_id INTEGER, lang TEXT NOT NULL DEFAULT 'en',
  types_json TEXT, created_at TEXT, updated_at TEXT
);
CREATE INDEX IF NOT EXISTS ix_push_team ON push_registrations(favorite_team_id);
CREATE TABLE IF NOT EXISTS player_clearances (
  player_id INTEGER NOT NULL, evidence_at TEXT NOT NULL, source TEXT NOT NULL, detail TEXT, url TEXT, checked_at TEXT NOT NULL,
  PRIMARY KEY (player_id, evidence_at, source)
);
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT);
"""


def connect(path: Path | str) -> sqlite3.Connection:
    if str(path) != ":memory:":
        Path(path).parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(path), timeout=30, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA synchronous=NORMAL")  # safe with WAL: commits skip a disk flush each, the sync jobs write often
    conn.execute("PRAGMA foreign_keys=OFF")
    return conn


def _migrate(conn: sqlite3.Connection) -> None:
    """Bring older databases up to date: full box score per match; optional favorite team and types for pushes."""
    mcols = {r["name"] for r in conn.execute("PRAGMA table_info(matches)")}
    if mcols and "boxscore_json" not in mcols:
        conn.execute("ALTER TABLE matches ADD COLUMN boxscore_json TEXT")
    if mcols and "counters_json" not in mcols:
        conn.execute("ALTER TABLE matches ADD COLUMN counters_json TEXT")
    pcols = {r["name"] for r in conn.execute("PRAGMA table_info(players)")}
    if pcols and "left_team_id" not in pcols:  # a departure read from the news before acb.com shows it
        conn.execute("ALTER TABLE players ADD COLUMN left_team_id INTEGER")
        conn.execute("ALTER TABLE players ADD COLUMN left_at TEXT")
    cols = {r["name"] for r in conn.execute("PRAGMA table_info(push_registrations)")}
    if cols and "types_json" not in cols:
        conn.executescript("""
            ALTER TABLE push_registrations RENAME TO push_registrations_old;
            CREATE TABLE push_registrations (
              token TEXT PRIMARY KEY, favorite_team_id INTEGER, lang TEXT NOT NULL DEFAULT 'en',
              types_json TEXT, created_at TEXT, updated_at TEXT);
            INSERT INTO push_registrations(token,favorite_team_id,lang,created_at,updated_at)
              SELECT token,favorite_team_id,lang,created_at,updated_at FROM push_registrations_old;
            DROP TABLE push_registrations_old;
            CREATE INDEX IF NOT EXISTS ix_push_team ON push_registrations(favorite_team_id);
        """)


def init_db(path: Path | str) -> None:
    conn = connect(path)
    try:
        _migrate(conn)
        conn.executescript(SCHEMA)
        conn.commit()
    finally:
        conn.close()


@contextmanager
def session(path: Path | str):
    """Open a connection, commit on success, roll back on error, always close."""
    conn = connect(path)
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()
