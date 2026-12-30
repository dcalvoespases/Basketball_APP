"""Data synchronisation jobs: fetch -> parse -> validate -> upsert. A failing job logs a clear
warning and leaves the stored data untouched (nothing is ever wiped)."""
import asyncio
import json
import logging
import time
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone

from . import classify, events, parsers
from .config import Settings
from .db import session
from .fetcher import Fetcher, OfflineError
from .parsers import SchemaError

log = logging.getLogger("acb.sync")
BASE = "https://acb.com"
LIVE = "https://live.acb.com"
NEWS_FEEDS = {
    "AS": "https://feeds.as.com/mrss-s/list/as/site/as.com/section/baloncesto/subsection/acb",
    "Mundo Deportivo": "https://www.mundodeportivo.com/rss/baloncesto",
    "Solobasket": "https://www.solobasket.com/feed",
    "Eurohoops": "https://www.eurohoops.net/es/feed/",
    "Encestando": "https://www.encestando.es/feed",
}
ACB_NEWS_SITEMAP = f"{BASE}/sitemaps/noticias-recientes/sitemap.xml"
ALWAYS_RELEVANT = {"AS", "ACB"}  # dedicated ACB feeds, no keyword filter needed
ACB_WORDS = ("acb", "liga endesa", "copa del rey", "supercopa endesa")
LEFT_DAYS = 30  # a departure read from the news holds this long; acb.com has caught up by then
FRESH_NEWS = timedelta(hours=6)  # older items (first run, late feeds) do not trigger team refreshes
_RETRY_AFTER = timedelta(minutes=30)


BOX_SECONDS = 15  # while a game is live its (heavier) box score page is re-read at most this often


class LiveFeed:
    """A version number for live data: bumped whenever a live game changes, so waiting apps hear of it at once."""

    def __init__(self):
        self.version = 0
        self.active = False  # a game is live or about to start
        self._changed = asyncio.Event()

    def bump(self) -> None:
        self.version += 1
        self._changed.set()
        self._changed = asyncio.Event()

    async def wait(self, since: int, timeout: float) -> None:
        if since != self.version or not self.active:
            return
        try:
            await asyncio.wait_for(self._changed.wait(), timeout)
        except asyncio.TimeoutError:
            pass


@dataclass
class Ctx:
    settings: Settings
    fetcher: Fetcher
    db_path: object
    league_dirty: asyncio.Event = field(default_factory=asyncio.Event)
    match_attempts: dict = field(default_factory=dict)
    live: LiveFeed = field(default_factory=LiveFeed)
    push_dirty: asyncio.Event = field(default_factory=asyncio.Event)  # new events: send pushes now
    box_at: dict = field(default_factory=dict)  # match id -> monotonic time of the last live box score


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _iso(dt: datetime) -> str:
    return dt.strftime("%Y-%m-%dT%H:%M:%SZ")


def set_meta(conn, key: str, value: str) -> None:
    conn.execute("INSERT INTO meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
                 (key, value))


async def run_job(ctx: Ctx, name: str, coro_fn, *args) -> bool:
    """Run one job; never raises. Records last success/error in the meta table."""
    try:
        await coro_fn(ctx, *args)
    except OfflineError:
        return False
    except SchemaError as e:
        log.warning("ACB SCHEMA CHANGE in job '%s': %s. Keeping last good data.", name, e)
        err = f"schema: {e}"
    except Exception as e:  # network errors, HTTP errors, unexpected data
        log.warning("job '%s' failed: %s: %s. Keeping last good data.", name, type(e).__name__, e)
        err = f"{type(e).__name__}: {e}"
    else:
        with session(ctx.db_path) as conn:
            set_meta(conn, f"job.{name}.ok", _iso(_now()))
        return True
    with session(ctx.db_path) as conn:
        set_meta(conn, f"job.{name}.error", f"{_iso(_now())} {err}"[:500])
    return False


# ------------------------------------------------------------------- teams

def upsert_team(conn, t: dict) -> None:
    conn.execute(
        "INSERT INTO teams(id,club_id,name,short_name,abbr,color,text_color,logo,logo_alt,updated_at)"
        " VALUES (:id,:club_id,:name,:short_name,:abbr,:color,:text_color,:logo,:logo_alt,:now)"
        " ON CONFLICT(id) DO UPDATE SET club_id=excluded.club_id, name=excluded.name,"
        " short_name=excluded.short_name, abbr=excluded.abbr, color=excluded.color,"
        " text_color=excluded.text_color, logo=excluded.logo, logo_alt=excluded.logo_alt,"
        " updated_at=excluded.updated_at", {**t, "now": _iso(_now())})


async def check_league_events(ctx: Ctx) -> None:
    """Round summaries, new leader and Copa del Rey line-up (needs fresh standings and calendar)."""
    with session(ctx.db_path) as conn:
        made = events.league_round_events(conn)
    if made:
        log.info("league events: %s", made)


async def sync_standings(ctx: Ctx) -> None:
    html = await ctx.fetcher.get(f"{BASE}/es/liga/clasificacion?editionId={ctx.settings.edition_id}", ttl=60)
    rows = parsers.parse_standings(html)
    now = _iso(_now())
    with session(ctx.db_path) as conn:
        for r in rows:
            upsert_team(conn, r["team"])
            conn.execute(
                "INSERT INTO standings(team_id,position,played,wins,losses,points_for,points_against,plus_minus,"
                "home_wins,home_losses,away_wins,away_losses,streak_type,streak_count,updated_at)"
                " VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(team_id) DO UPDATE SET"
                " position=excluded.position, played=excluded.played, wins=excluded.wins,"
                " losses=excluded.losses, points_for=excluded.points_for,"
                " points_against=excluded.points_against, plus_minus=excluded.plus_minus,"
                " home_wins=excluded.home_wins, home_losses=excluded.home_losses,"
                " away_wins=excluded.away_wins, away_losses=excluded.away_losses,"
                " streak_type=excluded.streak_type, streak_count=excluded.streak_count,"
                " updated_at=excluded.updated_at",
                (r["team"]["id"], r["position"], r["played"], r["wins"], r["losses"], r["points_for"],
                 r["points_against"], r["plus_minus"], r["home_wins"], r["home_losses"], r["away_wins"],
                 r["away_losses"], r["streak_type"], r["streak_count"], now))
    log.info("standings synced (%d teams)", len(rows))


def upsert_match(conn, m: dict) -> None:
    now = _iso(_now())
    conn.execute(
        "INSERT INTO matches(id,round,home_id,away_id,home_score,away_score,start_utc,status,quarter,updated_at)"
        " VALUES (?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET round=excluded.round,"
        " home_id=excluded.home_id, away_id=excluded.away_id, home_score=excluded.home_score,"
        " away_score=excluded.away_score, start_utc=excluded.start_utc, status=excluded.status,"
        " quarter=excluded.quarter, updated_at=excluded.updated_at"
        # the calendar page can lag behind the live page: it never puts a finished game back in play
        " WHERE NOT (matches.status='FINALIZED' AND excluded.status!='FINALIZED')",
        (m["id"], m["round"], m["home"]["id"], m["away"]["id"], m["home_score"], m["away_score"],
         m["start_utc"], m["status"], m["quarter"], now))


async def sync_calendar(ctx: Ctx) -> None:
    html = await ctx.fetcher.get(f"{BASE}/es/liga/calendario?editionId={ctx.settings.edition_id}", ttl=60)
    matches = parsers.parse_calendar(html)
    with session(ctx.db_path) as conn:
        for m in matches:
            upsert_team(conn, m["home"])
            upsert_team(conn, m["away"])
            upsert_match(conn, m)
    log.info("calendar synced (%d matches)", len(matches))


async def sync_teams_list(ctx: Ctx) -> None:
    html = await ctx.fetcher.get(f"{BASE}/es/liga/equipos?editionId={ctx.settings.edition_id}", ttl=60)
    teams = parsers.parse_teams_list(html)
    with session(ctx.db_path) as conn:
        for t in teams:
            upsert_team(conn, t)
            if t["slug"]:
                conn.execute("UPDATE teams SET slug=? WHERE id=?", (t["slug"], t["id"]))


def upsert_player_basic(conn, p: dict, team_id: int | None, overwrite_team: bool) -> None:
    now = _iso(_now())
    conn.execute(
        "INSERT INTO players(id,team_id,name,first_name,last_name,number,position_raw,photo,photo_transparent,"
        "updated_at) VALUES (:id,:team_id,:name,:first_name,:last_name,:number,:position_raw,:photo,"
        ":photo_transparent,:now) ON CONFLICT(id) DO UPDATE SET"
        # a departure from the news wins over acb.com still listing the player at that club
        " team_id=CASE WHEN :ow AND NOT (players.left_team_id IS excluded.team_id AND players.left_at > :cut)"
        " THEN excluded.team_id ELSE players.team_id END,"
        " name=COALESCE(excluded.name, players.name), first_name=COALESCE(excluded.first_name, players.first_name),"
        " last_name=COALESCE(excluded.last_name, players.last_name),"
        " number=COALESCE(excluded.number, players.number),"
        " position_raw=COALESCE(excluded.position_raw, players.position_raw),"
        " photo=COALESCE(excluded.photo, players.photo),"
        " photo_transparent=COALESCE(excluded.photo_transparent, players.photo_transparent),"
        " updated_at=excluded.updated_at",
        {**p, "team_id": team_id, "now": now, "ow": 1 if overwrite_team else 0,
         "cut": _iso(_now() - timedelta(days=LEFT_DAYS))})


async def sync_team(ctx: Ctx, team_id: int) -> None:
    with session(ctx.db_path) as conn:
        row = conn.execute("SELECT club_id, slug FROM teams WHERE id=?", (team_id,)).fetchone()
    if not row:
        return
    slug = row["slug"] or "team"
    html = await ctx.fetcher.get(
        f"{BASE}/es/liga/equipos/{slug}-{row['club_id']}?editionId={ctx.settings.edition_id}", ttl=60)
    page = parsers.parse_team_page(html)
    players = {p["id"]: p for p in page["players"]}
    try:
        squad = await ctx.fetcher.get(
            f"{BASE}/es/liga/equipos/{slug}-{row['club_id']}/plantilla?editionId={ctx.settings.edition_id}", ttl=60)
        players.update({p["id"]: p for p in parsers.parse_squad_page(squad)})
        complete = True
    except Exception as e:  # the short list still beats nothing, but then nobody is detached from the team
        log.warning("team %s full squad unavailable: %s", team_id, e)
        complete = False
    try:  # every player's season numbers in one page, long before the player pages are all read
        team_stats = parsers.parse_team_stats_page(await ctx.fetcher.get(
            f"{BASE}/es/liga/equipos/{slug}-{row['club_id']}/estadisticas?editionId={ctx.settings.edition_id}", ttl=60))
    except OfflineError:
        raise
    except Exception as e:  # the player pages fill them in later anyway
        log.warning("team %s stats page unavailable: %s", team_id, e)
        team_stats = {}
    st = page["stadium"]
    with session(ctx.db_path) as conn:
        conn.execute(
            "UPDATE teams SET stadium_name=?, stadium_address=?, stadium_capacity=?, stadium_photo=?, founded=?,"
            " web_url=?, ticketing_url=?, social_json=?, roster_synced_at=? WHERE id=?",
            (st["name"], st["address"], st["capacity"], st["photo"], page["founded"], page["web_url"],
             page["ticketing_url"], json.dumps(page["social"]), _iso(_now()), team_id))
        for p in players.values():
            upsert_player_basic(conn, p, team_id, overwrite_team=True)
        conn.executemany("UPDATE players SET stats_json=? WHERE id=?",
                         [(json.dumps(s), pid) for pid, s in team_stats.items() if pid in players])
        ids = list(players)
        if complete and len(ids) >= 5:  # players that left the squad are detached from the team, not deleted
            marks = ",".join("?" * len(ids))
            conn.execute(f"UPDATE players SET team_id=NULL WHERE team_id=? AND id NOT IN ({marks})",
                         (team_id, *ids))
    log.info("team %s synced (%d players)", team_id, len(players))


async def sync_all_teams(ctx: Ctx) -> None:
    with session(ctx.db_path) as conn:
        ids = [r["id"] for r in conn.execute("SELECT id FROM teams ORDER BY roster_synced_at IS NOT NULL, "
                                             "roster_synced_at, id")]
    for tid in ids:
        await run_job(ctx, f"team.{tid}", sync_team, tid)


# ------------------------------------------------------------------ players

async def sync_player(ctx: Ctx, player_id: int) -> None:
    html = await ctx.fetcher.get(
        f"{BASE}/es/liga/jugadores/player-{player_id}?editionId={ctx.settings.edition_id}", ttl=60)
    data = parsers.parse_player_page(html)
    with session(ctx.db_path) as conn:
        # the team roster page leaves some positions/numbers blank; the player page has them
        if data["player"]["id"] == player_id:
            upsert_player_basic(conn, data["player"], data["team_id"], overwrite_team=False)
        conn.execute(
            "UPDATE players SET bio_json=?, stats_json=?, stats_synced_at=? WHERE id=?",
            (json.dumps(data["bio"], ensure_ascii=False),
             json.dumps(data["stats"]) if data["stats"] else None, _iso(_now()), player_id))


async def sync_players(ctx: Ctx, max_age_seconds: float | None = None) -> int:
    """Refresh player pages (current rosters plus anyone who played this season, e.g. players who left),
    never-synced first then oldest. Returns how many were fetched."""
    age = max_age_seconds if max_age_seconds is not None else ctx.settings.players_seconds
    cutoff = _iso(_now() - timedelta(seconds=age))
    with session(ctx.db_path) as conn:
        ids = [r["id"] for r in conn.execute(
            "SELECT id FROM players WHERE (team_id IS NOT NULL OR id IN (SELECT player_id FROM player_games))"
            " AND (stats_synced_at IS NULL OR stats_synced_at < ?)"
            " ORDER BY stats_synced_at IS NOT NULL, stats_synced_at", (cutoff,))]
    n = 0
    for pid in ids:
        if await run_job(ctx, f"player.{pid}", sync_player, pid):
            n += 1
    return n


# ------------------------------------------------------------------ matches

def store_match_details(conn, parsed: dict) -> bool:
    """Persist header, per-player box score and shots of one match. Returns True when the
    match is final and its detail rows were stored."""
    h = parsed["header"]
    mid = h["match_id"]
    conn.execute(
        "UPDATE matches SET status=?, quarter=?, home_score=?, away_score=?, time_left=?,"
        " quarter_scores_json=?, counters_json=?, updated_at=? WHERE id=?",
        (h["status"], h["quarter"], h["home_score"], h["away_score"], h["time_left"],
         json.dumps(h["quarter_scores"]), json.dumps(h["counters"]), _iso(_now()), mid))
    if h["status"] != "FINALIZED" or not (parsed["players"] or parsed["shots"]):
        return False
    agg = parsers.aggregate_player_shots(parsed["shots"])
    team_of = {s["player_id"]: s["team_id"] for s in parsed["shots"]}
    seen = set()
    for p in parsed["players"]:
        seen.add(p["player_id"])
        a = agg.get(p["player_id"], {})
        upsert_player_basic(conn, {"id": p["player_id"], "name": p["name"], "first_name": None,
                                   "last_name": None, "number": p["number"], "position_raw": None,
                                   "photo": p["photo"], "photo_transparent": None}, p["team_id"],
                            overwrite_team=False)
        _put_player_game(conn, mid, p["player_id"], p["team_id"], p, a)
    for pid, a in agg.items():  # shooters missing from the lineup (should not happen)
        if pid not in seen:
            _put_player_game(conn, mid, pid, team_of.get(pid), {}, a)
    conn.execute("DELETE FROM shots WHERE match_id=?", (mid,))
    conn.executemany(
        "INSERT OR REPLACE INTO shots(match_id,shot_id,player_id,team_id,x,y,made,points,quarter,minute,second,"
        "play_type,is_dunk,zone) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
        [(mid, s["shot_id"], s["player_id"], s["team_id"], s["x"], s["y"], s["made"], s["points"], s["quarter"],
          s["minute"], s["second"], s["play_type"], s["is_dunk"], s["zone"]) for s in parsed["shots"]])
    conn.execute("UPDATE matches SET details_synced=1 WHERE id=?", (mid,))
    return True


def _put_player_game(conn, mid, pid, team_id, p: dict, a: dict) -> None:
    conn.execute(
        "INSERT OR REPLACE INTO player_games(match_id,player_id,team_id,minutes,points,rebounds,assists,fouls,"
        "plus_minus,valuation,fgm,fga,tpm,tpa,twm,twa,shot_points,quarters_json)"
        " VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
        (mid, pid, team_id, p.get("minutes"), p.get("points"), p.get("rebounds"), p.get("assists"),
         p.get("fouls"), p.get("plus_minus"), p.get("valuation"), a.get("fgm"), a.get("fga"), a.get("tpm"),
         a.get("tpa"), a.get("twm"), a.get("twa"), a.get("shot_points"), json.dumps(a.get("quarters", {}))))


def _team_names(conn) -> dict[int, str]:
    return {r["id"]: r["name"] for r in conn.execute("SELECT id, name FROM teams")}


async def fetch_match(ctx: Ctx, match_id: int, lane: str | None = None) -> dict:
    html = await ctx.fetcher.get(f"{LIVE}/es/partidos/match-{match_id}/resumen", ttl=2, lane=lane)
    return parsers.parse_match_page(html)


async def sync_boxscore(ctx: Ctx, match_id: int, header: dict, lane: str | None = None) -> None:
    """Full box score (live screen): refreshed every BOX_SECONDS while live, fetched once more when final."""
    html = await ctx.fetcher.get(f"{LIVE}/es/partidos/match-{match_id}/estadisticas", ttl=2, lane=lane)
    teams = parsers.parse_statistics_page(html)
    sides = {"home": teams.get(header["home_team_id"]), "away": teams.get(header["away_team_id"])}
    if not all(sides.values()):
        raise SchemaError(f"statistics teams {list(teams)} do not match match {match_id}")
    with session(ctx.db_path) as conn:
        conn.execute("UPDATE matches SET boxscore_json=? WHERE id=?", (json.dumps(sides), match_id))


_SIGNATURE = "SELECT status, home_score, away_score, quarter, time_left, counters_json FROM matches WHERE id=?"


async def sync_match(ctx: Ctx, match_id: int, lane: str | None = None) -> None:
    """Fetch one match center page, store state, details (if final), the full box score and events.
    Any change to the score, clock or state bumps the live version so waiting apps refresh at once, before the box
    score is read; the box score then bumps it again."""
    parsed = await fetch_match(ctx, match_id, lane)
    if parsed["header"]["match_id"] != match_id:
        raise SchemaError(f"match page id mismatch {parsed['header']['match_id']} != {match_id}")
    with session(ctx.db_path) as conn:
        was = conn.execute("SELECT status, details_synced FROM matches WHERE id=?", (match_id,)).fetchone()
        before = conn.execute(_SIGNATURE, (match_id,)).fetchone()
        stored = store_match_details(conn, parsed)
        changed = tuple(before or ()) != tuple(conn.execute(_SIGNATURE, (match_id,)).fetchone() or ())
        evs = events.compute_match_events(parsed["header"], parsed["players"], _team_names(conn))
        start = conn.execute("SELECT start_utc FROM matches WHERE id=?", (match_id,)).fetchone()
        events.store_match_events(conn, match_id, evs, start["start_utc"] if start else None)
    if changed:
        ctx.live.bump()
    ctx.push_dirty.set()  # any new match event goes out now, not at the next push check
    state = events.match_state(parsed["header"]["status"])
    box_due = state == "live" and time.monotonic() - ctx.box_at.get(match_id, float("-inf")) >= BOX_SECONDS
    # a game that has just ended is read once more: the box score stored while it was live lacks its last seconds
    final_due = state == "finished" and not (was and was["details_synced"] and _has_boxscore(ctx, match_id))
    if box_due or final_due:
        ctx.box_at[match_id] = time.monotonic()  # also when it fails: a broken page is retried every BOX_SECONDS, not every poll
        try:
            await sync_boxscore(ctx, match_id, parsed["header"], lane)
            ctx.live.bump()
        except OfflineError:
            raise
        except Exception as e:  # the score is already stored; the box score is a bonus
            log.warning("box score of match %s failed: %s", match_id, e)
            if final_due:  # the backfill tries again; until then the last live one stays
                with session(ctx.db_path) as conn:
                    conn.execute("UPDATE matches SET details_synced=0 WHERE id=?", (match_id,))
    if parsed["header"]["status"] == "FINALIZED" and not (was and was["status"] == "FINALIZED"):
        ctx.league_dirty.set()  # standings changed
    if not stored and parsed["header"]["status"] == "FINALIZED":
        log.warning("match %s is final but has no box score/shots yet", match_id)


def _has_boxscore(ctx: Ctx, match_id: int) -> bool:
    with session(ctx.db_path) as conn:
        r = conn.execute("SELECT boxscore_json FROM matches WHERE id=?", (match_id,)).fetchone()
    return bool(r and r["boxscore_json"])


async def backfill_matches(ctx: Ctx) -> int:
    """Store details and the box score of every finalized match missing them (resumable)."""
    n = 0
    while True:
        with session(ctx.db_path) as conn:
            # also finished matches stored before full box scores existed
            rows = conn.execute("SELECT id FROM matches WHERE status='FINALIZED'"
                                " AND (details_synced=0 OR boxscore_json IS NULL)"
                                " ORDER BY start_utc").fetchall()
        now = _now()
        todo = [r["id"] for r in rows if now - ctx.match_attempts.get(r["id"], now - 2 * _RETRY_AFTER) >= _RETRY_AFTER]
        if not todo:
            return n
        mid = todo[0]
        ctx.match_attempts[mid] = now
        if await run_job(ctx, f"match.{mid}", sync_match, mid):
            n += 1
        elif ctx.fetcher.offline:
            return n


async def poll_live(ctx: Ctx) -> int:
    """Poll matches that should be in progress (started in the last 3.5 h, not finalized)."""
    now = _now()
    lo, hi = _iso(now - timedelta(hours=3.5)), _iso(now + timedelta(minutes=15))
    with session(ctx.db_path) as conn:
        ids = [r["id"] for r in conn.execute(
            "SELECT id FROM matches WHERE status!='FINALIZED' AND status!='UNSCHEDULED' AND start_utc BETWEEN ? AND ?",
            (lo, hi))]
    ctx.live.active = bool(ids)
    # all games side by side, on the live lane: they never wait behind the background jobs' queue
    done = await asyncio.gather(*(run_job(ctx, f"live.{mid}", sync_match, mid, "live") for mid in ids))
    return sum(done)


# --------------------------------------------------------------------- news

def _relevant(item: dict, teams_found: list[int]) -> bool:
    if item["source"] in ALWAYS_RELEVANT or teams_found:
        return True
    text = classify.norm(item["text"])
    return any(w in text for w in ACB_WORDS)


def ingest_news(conn, items: list[dict], now: datetime | None = None) -> int:
    """Classify, dedupe by link and store news; create injury/transfer/coach/team-news events for new items.
    Only the title, date, source, link and image are stored (never article text)."""
    now = now or _now()
    teams = [dict(r) for r in conn.execute("SELECT id, club_id, name, short_name FROM teams")]
    players = [dict(r) for r in conn.execute(
        "SELECT id, name, first_name, last_name FROM players WHERE team_id IS NOT NULL")]
    added = 0
    for it in items:
        if conn.execute("SELECT 1 FROM news WHERE link=?", (it["link"],)).fetchone():
            continue
        tids = classify.match_teams(it["title"], teams)
        if not _relevant(it, tids):
            continue
        category, recovery = classify.classify(it["text"])
        pid = classify.match_player(it["title"], players)
        published = it["published_at"] or _iso(now)
        cur = conn.execute(
            "INSERT INTO news(link,title,published_at,source,image,category,recovery,player_id,created_at)"
            " VALUES (?,?,?,?,?,?,?,?,?)",
            (it["link"], it["title"], published, it["source"], it["image"], category,
             1 if recovery else 0, pid, _iso(now)))
        nid = cur.lastrowid
        conn.executemany("INSERT OR IGNORE INTO news_teams(news_id, team_id) VALUES (?,?)",
                         [(nid, t) for t in tids])
        added += 1
        age = now - datetime.fromisoformat(published.replace("Z", "+00:00"))
        silent = age > timedelta(hours=6)
        stamp = published if silent else None
        pname = next((p["name"] for p in players if p["id"] == pid), None)
        data = {"headline": it["title"], "link": it["link"], "source": it["source"],
                "published_at": published, "player": pname, "details": events.TODO}
        names = {t["id"]: t["name"] for t in teams}
        if category in ("injury", "transfer"):
            etype = "injury" if category == "injury" else "trade"
            for tid in tids or [None]:
                events.insert_event(conn, f"news:{nid}:{tid or 0}", etype, team_id=tid, player_id=pid,
                                    data=data, notified=silent, created_at=stamp)
        elif tids and classify.is_coach_change(it["title"]):
            events.insert_event(conn, f"coach:{nid}", "coach", team_id=tids[0],
                                data={**data, "team": names.get(tids[0])}, notified=silent, created_at=stamp)
        elif tids:  # any other story about a team: an update for that team's fans
            for tid in tids:
                events.insert_event(conn, f"news:{nid}:{tid}", "team_news", team_id=tid, player_id=pid,
                                    data={**data, "team": names.get(tid)}, notified=silent, created_at=stamp)
    return added


def reclassify_recent(conn, now: datetime | None = None) -> int:
    """Re-read the headlines of the last week's general news with the current keywords (a new departure phrase
    then also applies to news already stored). Returns how many changed category."""
    since = _iso((now or _now()) - timedelta(days=7))
    n = 0
    for r in conn.execute("SELECT id, title FROM news WHERE category='general' AND published_at>=?",
                          (since,)).fetchall():
        category, recovery = classify.classify(r["title"])
        if category != "general":
            conn.execute("UPDATE news SET category=?, recovery=? WHERE id=?", (category, 1 if recovery else 0, r["id"]))
            n += 1
    return n


def apply_departures(conn, now: datetime | None = None) -> set[int]:
    """A headline saying a named player leaves a named club takes him off that roster at once, before acb.com
    updates its squad page. Returns the teams that changed."""
    since = _iso((now or _now()) - timedelta(days=LEFT_DAYS))
    rows = conn.execute(
        "SELECT n.title, n.published_at, p.id AS pid, p.team_id FROM news n JOIN players p ON p.id=n.player_id"
        " JOIN news_teams nt ON nt.news_id=n.id AND nt.team_id=p.team_id"
        # a story naming two clubs may be about his arrival at the second one: only single-club stories count
        " WHERE n.category='transfer' AND n.published_at>=?"
        " AND (SELECT COUNT(*) FROM news_teams x WHERE x.news_id=n.id)=1 ORDER BY n.published_at", (since,)).fetchall()
    changed = set()
    for r in rows:
        if classify.is_departure(r["title"]):
            conn.execute("UPDATE players SET team_id=NULL, left_team_id=?, left_at=? WHERE id=?",
                         (r["team_id"], r["published_at"], r["pid"]))
            changed.add(r["team_id"])
            log.info("player %s left team %s (news: %s)", r["pid"], r["team_id"], r["title"])
    return changed


def news_followups(conn, since: str, now: datetime | None = None) -> tuple[set[int], set[int]]:
    """Teams and players to re-read after a news sync: those named in fresh news stored since `since`, and teams
    with transfer news in the last two days whose roster is over 30 minutes old (acb.com updates late)."""
    now = now or _now()
    fresh = _iso(now - FRESH_NEWS)
    rows = conn.execute("SELECT n.player_id, nt.team_id FROM news n LEFT JOIN news_teams nt ON nt.news_id=n.id"
                        " WHERE n.created_at>=? AND n.published_at>=?", (since, fresh)).fetchall()
    teams = {r["team_id"] for r in rows if r["team_id"]}
    players = {r["player_id"] for r in rows if r["player_id"]}
    teams |= {r["id"] for r in conn.execute(
        "SELECT DISTINCT t.id FROM teams t JOIN news_teams nt ON nt.team_id=t.id JOIN news n ON n.id=nt.news_id"
        " WHERE n.category='transfer' AND n.published_at>=? AND (t.roster_synced_at IS NULL OR t.roster_synced_at<?)",
        (_iso(now - timedelta(days=2)), _iso(now - timedelta(minutes=30))))}
    return teams, players


async def sync_news(ctx: Ctx) -> None:
    started = _iso(_now())
    items: list[dict] = []
    errors = []
    for source, url in NEWS_FEEDS.items():
        try:
            items += parsers.parse_rss(await ctx.fetcher.get(url, ttl=120), source)
        except OfflineError:
            raise
        except Exception as e:  # one broken feed must not hide the others
            errors.append(f"{source}: {e}")
            log.warning("news feed %s failed: %s", source, e)
    try:
        items += parsers.parse_acb_sitemap(await ctx.fetcher.get(ACB_NEWS_SITEMAP, ttl=120))
    except OfflineError:
        raise
    except Exception as e:
        errors.append(f"ACB: {e}")
        log.warning("ACB news sitemap failed: %s", e)
    if not items:
        raise SchemaError("no news items from any source: " + "; ".join(errors))
    with session(ctx.db_path) as conn:
        added = ingest_news(conn, items)
        reclassify_recent(conn)
        left = apply_departures(conn)
        teams, players = news_followups(conn, started)
    log.info("news synced: %d new of %d items", added, len(items))
    # bring every team and player the news is about up to date now, not at the next 6-hour roster pass
    for tid in sorted(teams | left):
        await run_job(ctx, f"team.{tid}", sync_team, tid)
    for pid in sorted(players):
        await run_job(ctx, f"player.{pid}", sync_player, pid)


async def daily_sweep(ctx: Ctx) -> None:
    """The 05:00 pass: the current news (signings, departures, injuries), then every roster, team page and player page whatever
    their age, so the day starts with everything up to date. About 15 minutes at one request every 2 seconds."""
    await run_job(ctx, "news", sync_news)
    await run_job(ctx, "teams_list", sync_teams_list)
    await sync_all_teams(ctx)
    await sync_players(ctx, max_age_seconds=0)
