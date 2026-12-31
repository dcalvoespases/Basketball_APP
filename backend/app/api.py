"""HTTP API, prefix /api. JSON only; labels are localized through ?lang=es|ca|en."""
import functools
import inspect
import json
import math
import re
import sqlite3
from datetime import datetime, timedelta, timezone
from typing import Iterator
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.encoders import jsonable_encoder
from fastapi.responses import JSONResponse, Response
from fastapi.routing import APIRoute
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool

from . import classify, i18n, push
from .db import connect, session
from .events import TODO, match_state, render_event
from .zones import aggregate_zones

MADRID = ZoneInfo("Europe/Madrid")
class _Json(JSONResponse):
    """The endpoints build plain dicts and lists, so they go straight to json.dumps; anything else (a model, a
    date) still goes through FastAPI's generic encoder, which on its own takes as long as building a big list."""
    def render(self, content) -> bytes:
        return json.dumps(content, ensure_ascii=False, separators=(",", ":"), default=jsonable_encoder).encode()


class _DirectJsonRoute(APIRoute):
    def __init__(self, path, endpoint, **kwargs):
        if not inspect.iscoroutinefunction(endpoint):
            plain = endpoint

            @functools.wraps(plain)  # keeps the signature, so parameters and docs are unchanged
            def endpoint(*args, **kw):
                out = plain(*args, **kw)
                return out if isinstance(out, Response) else _Json(out)
        super().__init__(path, endpoint, **kwargs)


router = APIRouter(prefix="/api", route_class=_DirectJsonRoute)


# ------------------------------------------------------------------ plumbing

def get_conn(request: Request) -> Iterator[sqlite3.Connection]:
    conn = connect(request.app.state.db_path)
    try:
        yield conn
    finally:
        conn.close()


def get_lang(request: Request, lang: str | None = Query(None, description="es | ca | en")) -> str:
    return i18n.norm_lang(lang, request.app.state.settings.default_lang)


Conn = Depends(get_conn)
Lang = Depends(get_lang)


def _json(value, default=None):
    return json.loads(value) if value else default


def _pct(made, att):
    return round(100 * made / att, 1) if att else None


def team_brief(row) -> dict:
    return {"id": row["id"], "name": row["name"], "short_name": row["short_name"], "abbr": row["abbr"],
            "logo": row["logo"], "color": row["color"], "text_color": row["text_color"]}


def _teams_by_id(conn) -> dict[int, dict]:
    return {r["id"]: team_brief(r) for r in conn.execute("SELECT * FROM teams")}


def local_time(utc_iso: str | None) -> tuple[str | None, str | None]:
    if not utc_iso:
        return None, None
    dt = datetime.fromisoformat(utc_iso.replace("Z", "+00:00")).astimezone(MADRID)
    return dt.strftime("%Y-%m-%d"), dt.strftime("%H:%M")


POSITIONS = {"base": "PG", "escolta": "SG", "alero": "SF", "ala pivot": "PF", "pivot": "C"}


def position(raw: str | None, lang: str) -> dict:
    code = POSITIONS.get(classify.norm(raw or ""))
    return {"code": code, "label": i18n.t(f"position.{code}", lang) if code else None, "raw": raw}


def match_json(m, teams: dict, lang: str) -> dict:
    date, time_ = local_time(m["start_utc"])
    state = match_state(m["status"])
    started = state in ("live", "finished")  # ACB reports 0-0 for matches not played yet
    return {
        "id": m["id"], "round": m["round"], "start_utc": m["start_utc"], "date": date, "time": time_,
        "timezone": "Europe/Madrid", "status": m["status"], "state": state,
        "status_label": i18n.t(f"status.{state}", lang),
        "quarter": m["quarter"], "time_left": m["time_left"],
        "quarter_scores": _json(m["quarter_scores_json"], []),
        "home": {"team": teams.get(m["home_id"]), "score": m["home_score"] if started else None},
        "away": {"team": teams.get(m["away_id"]), "score": m["away_score"] if started else None},
    }


def _stats_view(d: dict | None) -> dict | None:
    if not d:
        return None
    return {
        "games": d.get("numGames"), "minutes": d.get("timePlayedFormatted"), "points": d.get("points"),
        "rebounds": d.get("rebounds"), "offensive_rebounds": d.get("offensiveRebounds"),
        "assists": d.get("assists"), "steals": d.get("steals"), "blocks": d.get("blocks"),
        "turnovers": d.get("turnovers"), "fouls": d.get("personalFouls"),
        "fouls_received": d.get("foulsReceived"), "valuation": d.get("rating"),
        "fg2_made": d.get("twoPointersMade"), "fg2_attempted": d.get("twoPointersAttempted"),
        "fg2_pct": d.get("twoPointersPercentage"), "fg3_made": d.get("threePointersMade"),
        "fg3_attempted": d.get("threePointersAttempted"), "fg3_pct": d.get("threePointersPercentage"),
        "ft_made": d.get("freeThrowsMade"), "ft_attempted": d.get("freeThrowsAttempted"),
        "ft_pct": d.get("freeThrowsPercentage"), "plus_minus": d.get("plusMinus"),
    }


def _computed_averages(conn, pid: int) -> dict | None:
    r = conn.execute("SELECT COUNT(*) n, AVG(points) p, AVG(rebounds) r, AVG(assists) a, AVG(valuation) v"
                     " FROM player_games WHERE player_id=? AND minutes IS NOT NULL AND minutes!='00:00'",
                     (pid,)).fetchone()
    if not r["n"]:
        return None
    return {"games": r["n"], "points": round(r["p"], 1), "rebounds": round(r["r"], 1),
            "assists": round(r["a"], 1), "valuation": round(r["v"], 1)}


def injury_status(conn, pids: list[int], lang: str, window_days: int) -> dict[int, dict]:
    """Player status derived from the latest injury/recovery news that names the player."""
    out = {p: {"state": "healthy", "label": i18n.t("player_status.healthy", lang), "reason": None,
               "source_url": None, "source": None, "date": None, "details": None,
               "status_source": "news_keyword_classification"} for p in pids}
    if not pids:
        return out
    since = (datetime.now(timezone.utc) - timedelta(days=window_days)).strftime("%Y-%m-%dT%H:%M:%SZ")
    marks = ",".join("?" * len(pids))
    rows = conn.execute(
        f"SELECT * FROM news WHERE player_id IN ({marks}) AND (category='injury' OR recovery=1)"
        " AND published_at>=? ORDER BY published_at DESC", (*pids, since)).fetchall()
    # the nightly sweep found him playing (or reported back) after an injury article: that article no longer counts
    cleared = {r[0]: r[1] for r in conn.execute(f"SELECT player_id, MAX(evidence_at) FROM player_clearances WHERE player_id IN ({marks}) GROUP BY player_id", pids)}
    seen = set()
    for n in rows:
        if n["player_id"] in seen:
            continue
        seen.add(n["player_id"])  # only the most recent relevant item decides
        if n["category"] == "injury" and not n["recovery"] and cleared.get(n["player_id"], "") < (n["published_at"] or ""):
            out[n["player_id"]].update({
                "state": "injured", "label": i18n.t("player_status.injured", lang), "reason": n["title"],
                "source_url": n["link"], "source": n["source"], "date": n["published_at"], "details": TODO})
    return out


# ------------------------------------------------------------------- health

@router.get("/health")
def health(request: Request, conn=Conn):
    c = lambda sql: conn.execute(sql).fetchone()[0]  # noqa: E731
    meta = {r["key"]: r["value"] for r in conn.execute("SELECT * FROM meta WHERE key LIKE 'job.%'")}
    return {
        "status": "ok",
        "offline": request.app.state.settings.offline,
        "edition_id": request.app.state.settings.edition_id,
        "counts": {
            "teams": c("SELECT COUNT(*) FROM teams"), "matches": c("SELECT COUNT(*) FROM matches"),
            "finished_matches": c("SELECT COUNT(*) FROM matches WHERE status='FINALIZED'"),
            "matches_with_details": c("SELECT COUNT(*) FROM matches WHERE details_synced=1"),
            "players": c("SELECT COUNT(*) FROM players"),
            "players_with_stats": c("SELECT COUNT(*) FROM players WHERE stats_json IS NOT NULL"),
            "shots": c("SELECT COUNT(*) FROM shots"), "news": c("SELECT COUNT(*) FROM news"),
            "events": c("SELECT COUNT(*) FROM events"),
            "push_registrations": c("SELECT COUNT(*) FROM push_registrations"),
        },
        "jobs_ok": {k[4:-3]: v for k, v in meta.items() if k.endswith(".ok") and not k.startswith("job.player.")
                    and not k.startswith("job.match.") and not k.startswith("job.team.")},
        "jobs_error": {k[4:-6]: v for k, v in meta.items() if k.endswith(".error")},
        "languages": i18n.available(),
    }


@router.get("/languages")
def languages():
    return [{"code": c, "name": i18n.t("language_name", c)} for c in i18n.available()]


# ---------------------------------------------------------------- standings

@router.get("/standings")
def standings(conn=Conn):
    rows = conn.execute("SELECT s.*, t.* FROM standings s JOIN teams t ON t.id=s.team_id"
                        " ORDER BY s.position").fetchall()
    return [standing_json(r) for r in rows]


def standing_json(r) -> dict:
    return {
        "position": r["position"], "team": team_brief(r), "played": r["played"], "wins": r["wins"],
        "losses": r["losses"], "points_for": r["points_for"], "points_against": r["points_against"],
        "plus_minus": r["plus_minus"],
        "home": {"wins": r["home_wins"], "losses": r["home_losses"]},
        "away": {"wins": r["away_wins"], "losses": r["away_losses"]},
        "streak": {"type": r["streak_type"], "count": r["streak_count"]},
    }


# -------------------------------------------------------------------- teams

def _team_row(conn, team_id: int):
    r = conn.execute("SELECT * FROM teams WHERE id=?", (team_id,)).fetchone()
    if not r:
        raise HTTPException(404, "team not found")
    return r


@router.get("/teams")
def teams(conn=Conn):
    return [team_brief(r) for r in conn.execute("SELECT * FROM teams ORDER BY name")]


@router.get("/teams/{team_id}")
def team_detail(team_id: int, conn=Conn):
    r = _team_row(conn, team_id)
    st = conn.execute("SELECT * FROM standings WHERE team_id=?", (team_id,)).fetchone()
    return {
        **team_brief(r), "club_id": r["club_id"], "alt_logo": r["logo_alt"], "founded": r["founded"],
        "web_url": r["web_url"], "ticketing_url": r["ticketing_url"], "social": _json(r["social_json"], {}),
        "stadium": {"name": r["stadium_name"], "address": r["stadium_address"],
                    "capacity": r["stadium_capacity"], "photo": r["stadium_photo"]},
        "standing": ({"position": st["position"], "played": st["played"], "wins": st["wins"],
                      "losses": st["losses"], "plus_minus": st["plus_minus"],
                      "streak": {"type": st["streak_type"], "count": st["streak_count"]}} if st else None),
    }


@router.get("/teams/{team_id}/calendar")
def team_calendar(team_id: int, status: str | None = Query(None, description="scheduled|live|finished"),
                  lang: str = Lang, conn=Conn):
    _team_row(conn, team_id)
    tm = _teams_by_id(conn)
    out = []
    for m in conn.execute("SELECT * FROM matches WHERE home_id=? OR away_id=? ORDER BY start_utc, id",
                          (team_id, team_id)):
        j = match_json(m, tm, lang)
        if status and j["state"] != status:
            continue
        home = m["home_id"] == team_id
        mine, theirs = (m["home_score"], m["away_score"]) if home else (m["away_score"], m["home_score"])
        if j["state"] in ("scheduled", "unscheduled"):
            mine = theirs = None
        result = None
        if j["state"] == "finished" and mine is not None and theirs is not None:
            result = "W" if mine > theirs else "L"
        out.append({
            "match_id": m["id"], "round": m["round"], "date": j["date"], "time": j["time"],
            "timezone": j["timezone"], "start_utc": m["start_utc"], "is_home": home,
            "opponent": tm.get(m["away_id"] if home else m["home_id"]),
            "score": {"team": mine, "opponent": theirs} if mine is not None else None,
            "status": m["status"], "state": j["state"], "status_label": j["status_label"], "result": result,
        })
    return out


def _player_compact(r, lang, status=None) -> dict:
    stats = _json(r["stats_json"], None)
    return {
        "id": r["id"], "name": r["name"], "first_name": (r["first_name"] or "").strip() or None,
        "number": r["number"], "photo": r["photo"], "photo_transparent": r["photo_transparent"], "position": position(r["position_raw"], lang),
        "averages": _stats_view(stats["averages"]) if stats else None,
        "status": status,
    }


def season_start(now: datetime | None = None) -> str:
    """The ACB season runs from autumn to June: games on or after 1 August belong to the current one."""
    now = now or datetime.now(timezone.utc)
    year = now.year if now.month >= 8 else now.year - 1
    return f"{year}-08-01T00:00:00Z"


@router.get("/teams/{team_id}/former")
def team_former(team_id: int, lang: str = Lang, conn=Conn):
    """Players who played for the team this season and are no longer on its roster, with why they left."""
    _team_row(conn, team_id)
    tm = _teams_by_id(conn)
    rows = conn.execute(
        "SELECT p.*, COUNT(*) AS games, MAX(m.start_utc) AS last_game FROM player_games g"
        " JOIN players p ON p.id=g.player_id JOIN matches m ON m.id=g.match_id"
        " WHERE g.team_id=? AND m.start_utc>=? AND (p.team_id IS NULL OR p.team_id!=?)"
        " GROUP BY p.id ORDER BY last_game DESC", (team_id, season_start(), team_id)).fetchall()
    out = []
    for r in rows:
        if r["team_id"] is not None and r["team_id"] in tm:
            reason = {"type": "team", "team": tm[r["team_id"]], "headline": None, "link": None}
        else:
            n = conn.execute("SELECT title, link FROM news WHERE player_id=? AND category='transfer'"
                             " ORDER BY published_at DESC LIMIT 1", (r["id"],)).fetchone()
            reason = ({"type": "news", "team": None, "headline": n["title"], "link": n["link"]} if n
                      else {"type": "unknown", "team": None, "headline": None, "link": None})
        out.append({**_player_compact(r, lang), "games": r["games"], "last_game": r["last_game"], "reason": reason})
    return out


@router.get("/teams/{team_id}/roster")
def team_roster(team_id: int, request: Request, lang: str = Lang, conn=Conn):
    _team_row(conn, team_id)
    rows = conn.execute("SELECT * FROM players WHERE team_id=? ORDER BY CAST(number AS INTEGER), name",
                        (team_id,)).fetchall()
    st = injury_status(conn, [r["id"] for r in rows], lang, request.app.state.settings.injury_window_days)
    return [_player_compact(r, lang, st[r["id"]]) for r in rows]


def news_json(conn, rows, lang: str) -> list[dict]:
    if not rows:
        return []
    ids = [r["id"] for r in rows]
    marks = ",".join("?" * len(ids))
    tm = _teams_by_id(conn)
    by_news: dict[int, list] = {}
    for nt in conn.execute(f"SELECT * FROM news_teams WHERE news_id IN ({marks})", ids):
        by_news.setdefault(nt["news_id"], []).append(tm.get(nt["team_id"]))
    pids = [r["player_id"] for r in rows if r["player_id"]]
    players = {}
    if pids:
        pm = ",".join("?" * len(pids))
        players = {p["id"]: {"id": p["id"], "name": p["name"], "number": p["number"], "photo": p["photo"]}
                   for p in conn.execute(f"SELECT id, name, number, photo FROM players WHERE id IN ({pm})", pids)}
    return [{
        "id": r["id"], "title": r["title"], "link": r["link"], "source": r["source"],
        "published_at": r["published_at"], "image": r["image"], "category": r["category"],
        "category_label": i18n.t(f"category.{r['category']}", lang),
        "teams": [t for t in by_news.get(r["id"], []) if t], "player": players.get(r["player_id"]),
    } for r in rows]


@router.get("/teams/{team_id}/news")
def team_news(team_id: int, category: str | None = None, limit: int = Query(30, ge=1, le=100),
              offset: int = Query(0, ge=0), lang: str = Lang, conn=Conn):
    _team_row(conn, team_id)
    sql = ("SELECT n.* FROM news n JOIN news_teams nt ON nt.news_id=n.id WHERE nt.team_id=?"
           + (" AND n.category=?" if category else "") + " ORDER BY n.published_at DESC, n.id DESC LIMIT ? OFFSET ?")
    args = [team_id] + ([category] if category else []) + [limit, offset]
    return news_json(conn, conn.execute(sql, args).fetchall(), lang)


# ------------------------------------------------------------------ players

def _box_line(r) -> dict:
    """The player's line in the full box score saved with the match: it has the steals and blocks the game row lacks."""
    data = _json(r["boxscore_json"], None) if r["points"] is not None else None  # no points at all: he did not play
    sides = (data or {}).values()
    return next((p for s in sides if s for p in s["players"] if p["player_id"] == r["player_id"]), {})


def game_json(r, tm: dict) -> dict:
    home = r["home_id"] == r["team_id"]
    mine, theirs = (r["home_score"], r["away_score"]) if home else (r["away_score"], r["home_score"])
    date, _ = local_time(r["start_utc"])
    box = _box_line(r)
    return {
        "match_id": r["match_id"], "date": date, "round": r["round"], "is_home": home,
        "opponent": tm.get(r["away_id"] if home else r["home_id"]),
        "score": {"team": mine, "opponent": theirs},
        "result": ("W" if mine > theirs else "L") if mine is not None and theirs is not None else None,
        "minutes": r["minutes"], "points": r["points"], "rebounds": r["rebounds"], "assists": r["assists"],
        "steals": box.get("steals"), "blocks": box.get("blocks"), "fouls": r["fouls"], "plus_minus": r["plus_minus"], "valuation": r["valuation"],
        "fg": {"made": r["fgm"], "attempted": r["fga"], "pct": _pct(r["fgm"], r["fga"])},
        "fg2": {"made": r["twm"], "attempted": r["twa"], "pct": _pct(r["twm"], r["twa"])},
        "fg3": {"made": r["tpm"], "attempted": r["tpa"], "pct": _pct(r["tpm"], r["tpa"])},
        "quarters": _json(r["quarters_json"], {}),
    }


def _games(conn, pid: int, limit: int | None = None) -> list[dict]:
    sql = ("SELECT g.*, m.home_id, m.away_id, m.home_score, m.away_score, m.start_utc, m.round, m.boxscore_json"
           " FROM player_games g JOIN matches m ON m.id=g.match_id WHERE g.player_id=?"
           " ORDER BY m.start_utc DESC" + (" LIMIT ?" if limit else ""))
    tm = _teams_by_id(conn)
    return [game_json(r, tm) for r in conn.execute(sql, (pid, limit) if limit else (pid,))]


def _player_row(conn, pid: int):
    r = conn.execute("SELECT * FROM players WHERE id=?", (pid,)).fetchone()
    if not r:
        raise HTTPException(404, "player not found")
    return r


@router.get("/players")
def players_on_rosters(lang: str = Lang, conn=Conn):
    """Every player on a current roster with season averages and team id, in one call (the league leaders)."""
    rows = conn.execute("SELECT * FROM players WHERE team_id IS NOT NULL ORDER BY team_id, id").fetchall()
    return [{**_player_compact(r, lang), "team_id": r["team_id"]} for r in rows]


LEADER_STATS = ("points", "rebounds", "assists", "steals", "blocks", "plus_minus")
LEADER_MIN_GAMES = 3  # a hot night in one game is not a league leader


@router.get("/leaders")
def league_leaders(lang: str = Lang, conn=Conn):
    """The top five players of the league for each stat (players on a roster, at least 3 games): all the Leaders screen
    needs, in a few KB instead of every player's season line."""
    rows = conn.execute("SELECT * FROM players WHERE team_id IS NOT NULL ORDER BY team_id, id").fetchall()
    lines = []
    for r in rows:
        stats = _json(r["stats_json"], None)
        a = _stats_view(stats.get("averages")) if stats else None
        if a and (a.get("games") or 0) >= LEADER_MIN_GAMES:
            lines.append((r, a))
    out = {}
    for stat in LEADER_STATS:
        top = sorted((x for x in lines if x[1].get(stat) is not None), key=lambda x: x[1][stat], reverse=True)[:5]
        out[stat] = [{"player": _player_compact(r, lang), "team_id": r["team_id"], "value": a[stat]} for r, a in top]
    return out


@router.get("/players/{player_id}")
def player_detail(player_id: int, request: Request, lang: str = Lang, conn=Conn):
    r = _player_row(conn, player_id)
    stats = _json(r["stats_json"], None)
    team = conn.execute("SELECT * FROM teams WHERE id=?", (r["team_id"],)).fetchone() if r["team_id"] else None
    status = injury_status(conn, [player_id], lang, request.app.state.settings.injury_window_days)[player_id]

    if stats and stats.get("averages"):
        pm_avg, pm_tot = stats["averages"].get("plusMinus"), (stats.get("totals") or {}).get("plusMinus")
        plus_minus = ({"total": pm_tot, "per_game": pm_avg, "source": "acb_player_page"}
                      if pm_avg is not None else TODO)
    else:
        plus_minus = TODO

    shots = [dict(s) for s in conn.execute(
        "SELECT match_id, x, y, made, points, quarter, zone FROM shots WHERE player_id=? ORDER BY match_id, shot_id",
        (player_id,))]
    zones = aggregate_zones(shots)
    for z in zones:
        z["label"] = i18n.t(f"zone.{z['zone']}", lang)

    return {
        "id": r["id"], "name": r["name"], "first_name": r["first_name"], "last_name": r["last_name"],
        "number": r["number"], "photo": r["photo"], "photo_transparent": r["photo_transparent"],
        "position": position(r["position_raw"], lang), "team": team_brief(team) if team else None,
        "bio": _json(r["bio_json"], None),
        "season": ({"source": "acb_player_page", "totals": _stats_view(stats.get("totals")),
                    "averages": _stats_view(stats.get("averages")), "per40": _stats_view(stats.get("per40"))}
                   if stats else {"source": "computed_from_stored_games", "totals": None,
                                  "averages": _computed_averages(conn, player_id), "per40": None}),
        "plus_minus": plus_minus,
        "status": status,
        "hot_zones": {"zones": zones, "total_shots": len(shots), "shots": shots},
        "last5": _games(conn, player_id, 5),
    }


@router.get("/players/{player_id}/games")
def player_games(player_id: int, conn=Conn):
    _player_row(conn, player_id)
    return _games(conn, player_id)


# ------------------------------------------------------------------ matches

@router.get("/live/wait")
async def live_wait(request: Request, since: int = -1, timeout: float = Query(25, ge=0, le=50), lang: str = Lang):
    """Long poll: answers as soon as a live game changes after version `since`, or after `timeout` seconds.
    `live` is false when no game is on, so the app can stop waiting until later. After a change `matches` carries
    the live games as /matches?status=live gives them, so the app shows the score without asking again."""
    feed = request.app.state.live
    await feed.wait(since, timeout)
    out = {"version": feed.version, "live": feed.active}  # the version first: the games read next are never older than it
    if out["version"] != since:
        out["matches"] = await run_in_threadpool(_live_matches, request.app.state.db_path, lang)
    return out


def _live_matches(db_path, lang: str) -> list[dict]:
    with session(db_path) as conn:
        return matches(status="live", round=None, team=None, limit=100, offset=0, order=None, lang=lang, conn=conn)


@router.get("/matches")
def matches(status: str | None = Query(None, description="upcoming|scheduled|live|finished"),
            round: int | None = None, team: int | None = None, limit: int = Query(100, ge=1, le=400),
            offset: int = Query(0, ge=0), order: str | None = Query(None, pattern="^(asc|desc)$"),
            lang: str = Lang, conn=Conn):
    where, args = [], []
    if round is not None:
        where.append("round=?"); args.append(round)
    if team is not None:
        where.append("(home_id=? OR away_id=?)"); args += [team, team]
    if status == "finished":
        where.append("status='FINALIZED'")
    elif status in ("upcoming", "scheduled", "live"):
        where.append("status!='FINALIZED'")
    elif status:
        raise HTTPException(422, "status must be upcoming, scheduled, live or finished")
    direction = (order or ("desc" if status == "finished" else "asc")).upper()
    rows = conn.execute(
        "SELECT * FROM matches" + (" WHERE " + " AND ".join(where) if where else "")
        + f" ORDER BY start_utc {direction}, id {direction} LIMIT 1000", args).fetchall()
    tm = _teams_by_id(conn)
    out = [match_json(m, tm, lang) for m in rows]
    if status in ("scheduled", "live"):
        out = [m for m in out if m["state"] == status]
    return out[offset:offset + limit]


@router.get("/matches/{match_id}")
def match_detail(match_id: int, request: Request, lang: str = Lang, conn=Conn):
    m = conn.execute("SELECT * FROM matches WHERE id=?", (match_id,)).fetchone()
    if not m:
        raise HTTPException(404, "match not found")
    tm = _teams_by_id(conn)
    out = match_json(m, tm, lang)
    box = {"home": [], "away": []}
    for g in conn.execute(
            "SELECT g.*, p.name, p.number, p.photo FROM player_games g LEFT JOIN players p ON p.id=g.player_id"
            " WHERE g.match_id=? ORDER BY g.points DESC, g.valuation DESC", (match_id,)):
        side = "home" if g["team_id"] == m["home_id"] else "away"
        box[side].append({
            "player_id": g["player_id"], "name": g["name"], "number": g["number"], "photo": g["photo"],
            "minutes": g["minutes"], "points": g["points"], "rebounds": g["rebounds"],
            "assists": g["assists"], "fouls": g["fouls"], "plus_minus": g["plus_minus"],
            "valuation": g["valuation"],
            "fg": {"made": g["fgm"], "attempted": g["fga"], "pct": _pct(g["fgm"], g["fga"])},
            "fg3": {"made": g["tpm"], "attempted": g["tpa"], "pct": _pct(g["tpm"], g["tpa"])},
        })
    out["box_score"] = box
    out["top_scorers"] = {s: (box[s][0] if box[s] else None) for s in ("home", "away")}
    out["counters"] = _json(m["counters_json"]) if out["state"] == "live" else None
    out["boxscore"] = _live_boxscore(conn, m, lang, request.app.state.settings.injury_window_days)
    return out


def _live_boxscore(conn, m, lang: str, window_days: int) -> dict | None:
    """Match screen: team totals, then per team who is on court, the rest of the dressed players (each with
    their full line: shots, rebounds, steals... for the finished-game table) and the roster players not
    dressed for the game (with their injury status)."""
    data = _json(m["boxscore_json"], None)
    if not data:
        return None
    out = {}
    for side, tid in (("home", m["home_id"]), ("away", m["away_id"])):
        d = data[side]
        players = d["players"]
        dressed = {p["player_id"] for p in players}
        rest = conn.execute("SELECT id, name, number, photo FROM players WHERE team_id=?"
                            " ORDER BY CAST(number AS INTEGER), name", (tid,)).fetchall()
        rest = [r for r in rest if r["id"] not in dressed]
        st = injury_status(conn, [r["id"] for r in rest], lang, window_days)
        out[side] = {
            "totals": d["totals"], "coach": d.get("coach"),
            "on_court": [p for p in players if p["on_court"]],
            "bench": [p for p in players if not p["on_court"]],
            "not_playing": [{"player_id": r["id"], "name": r["name"], "number": r["number"], "photo": r["photo"],
                             "status": st[r["id"]]} for r in rest],
        }
    return out


# ------------------------------------------------------------ match preview

SCORE_SD = 12.0  # spread of final margins around the expected one, in points (typical for pro basketball)


def estimate(home: dict | None, away: dict | None, home_adv: float) -> dict | None:
    """Expected score: each side scores the mean of its own points per game and what the rival allows,
    shifted by the league's home advantage; the win chance assumes a normal spread around that margin."""
    if not home or not away or not home["played"] or not away["played"]:
        return None
    per = lambda s, k: s[k] / s["played"]  # noqa: E731
    h = (per(home, "points_for") + per(away, "points_against")) / 2 + home_adv / 2
    a = (per(away, "points_for") + per(home, "points_against")) / 2 - home_adv / 2
    p = 0.5 * (1 + math.erf((h - a) / (SCORE_SD * math.sqrt(2))))
    return {"home": round(h), "away": round(a), "home_win_pct": round(100 * p), "away_win_pct": 100 - round(100 * p),
            "home_advantage": round(home_adv, 1), "games": min(home["played"], away["played"])}


def _home_advantage(conn) -> float:
    r = conn.execute("SELECT COUNT(*) n, AVG(home_score-away_score) d FROM matches WHERE status='FINALIZED'").fetchone()
    return min(8.0, max(0.0, r["d"])) if r["n"] >= 10 else 3.0  # too few games: a usual value


def _form(conn, team_id: int, before: str | None, tm: dict) -> list[dict]:
    """Last five finished games of a team, each with its best player (highest rating, then points)."""
    rows = conn.execute("SELECT * FROM matches WHERE status='FINALIZED' AND (home_id=? OR away_id=?)"
                        " AND start_utc<? ORDER BY start_utc DESC LIMIT 5",
                        (team_id, team_id, before or "9999")).fetchall()
    out = []
    for m in rows:
        home = m["home_id"] == team_id
        mine, theirs = (m["home_score"], m["away_score"]) if home else (m["away_score"], m["home_score"])
        b = conn.execute("SELECT g.player_id, g.points, g.rebounds, g.assists, g.valuation, p.name, p.last_name, p.number, p.photo FROM player_games g"
                         " LEFT JOIN players p ON p.id=g.player_id WHERE g.match_id=? AND g.team_id=?"
                         " ORDER BY g.valuation DESC, g.points DESC LIMIT 1", (m["id"], team_id)).fetchone()
        out.append({
            "match_id": m["id"], "date": local_time(m["start_utc"])[0], "is_home": home,
            "opponent": tm.get(m["away_id"] if home else m["home_id"]),
            "score": {"team": mine, "opponent": theirs}, "result": "W" if mine > theirs else "L",
            "best": dict(b) if b else None,
        })
    return out


@router.get("/matches/{match_id}/preview")
def match_preview(match_id: int, lang: str = Lang, conn=Conn):
    """Before a game: standings of both teams, earlier meetings, recent form and an estimated result."""
    m = conn.execute("SELECT * FROM matches WHERE id=?", (match_id,)).fetchone()
    if not m:
        raise HTTPException(404, "match not found")
    tm = _teams_by_id(conn)
    st = {r["team_id"]: standing_json(r) for r in conn.execute(
        "SELECT s.*, t.* FROM standings s JOIN teams t ON t.id=s.team_id WHERE s.team_id IN (?,?)",
        (m["home_id"], m["away_id"]))}
    h2h = conn.execute("SELECT * FROM matches WHERE status='FINALIZED' AND id!=? AND"
                       " ((home_id=? AND away_id=?) OR (home_id=? AND away_id=?)) ORDER BY start_utc DESC",
                       (match_id, m["home_id"], m["away_id"], m["away_id"], m["home_id"])).fetchall()
    venue = conn.execute("SELECT stadium_name FROM teams WHERE id=?", (m["home_id"],)).fetchone()
    home, away = st.get(m["home_id"]), st.get(m["away_id"])
    return {
        "match": match_json(m, tm, lang), "venue": venue["stadium_name"] if venue else None,
        "standings": {"home": home, "away": away},
        "head_to_head": [match_json(r, tm, lang) for r in h2h],
        "form": {"home": _form(conn, m["home_id"], m["start_utc"], tm),
                 "away": _form(conn, m["away_id"], m["start_utc"], tm)},
        "estimate": estimate(home, away, _home_advantage(conn)),
    }


# --------------------------------------------------------------------- news

@router.get("/news")
def news(category: str | None = Query(None, pattern="^(injury|transfer|general)$"),
         team: int | None = None, player: int | None = None, limit: int = Query(30, ge=1, le=100), offset: int = Query(0, ge=0),
         lang: str = Lang, conn=Conn):
    where, args = [], []
    if player:
        where.append("n.player_id=?"); args.append(player)
    if category:
        where.append("n.category=?"); args.append(category)
    if team:
        where.append("n.id IN (SELECT news_id FROM news_teams WHERE team_id=?)"); args.append(team)
    sql = ("SELECT n.* FROM news n" + (" WHERE " + " AND ".join(where) if where else "")
           + " ORDER BY n.published_at DESC, n.id DESC LIMIT ? OFFSET ?")
    return news_json(conn, conn.execute(sql, (*args, limit, offset)).fetchall(), lang)


# ------------------------------------------------------------------- events

@router.get("/events")
def events_feed(since: str | None = Query(None, description="event id or ISO timestamp"),
                team: int | None = None, type: str | None = None,
                limit: int = Query(50, ge=1, le=200), lang: str = Lang, conn=Conn):
    where, args = [], []
    if since:
        if re.fullmatch(r"\d+", since):
            where.append("e.id>?"); args.append(int(since))
        else:
            where.append("e.created_at>?"); args.append(since)
    if team is not None:
        where.append("(e.team_id=? OR e.match_id IN (SELECT id FROM matches WHERE home_id=? OR away_id=?))")
        args += [team, team, team]
    if type:
        where.append("e.type=?"); args.append(type)
    rows = conn.execute("SELECT e.* FROM events e" + (" WHERE " + " AND ".join(where) if where else "")
                        + " ORDER BY e.id DESC LIMIT ?", (*args, limit)).fetchall()
    tm = _teams_by_id(conn)
    out = []
    for e in rows:
        text = render_event(e, lang)
        out.append({"id": e["id"], "type": e["type"], "created_at": e["created_at"], "match_id": e["match_id"],
                    "team": tm.get(e["team_id"]), "player_id": e["player_id"], "title": text["title"],
                    "body": text["body"], "data": text["data"]})
    last = conn.execute("SELECT COALESCE(MAX(id),0) FROM events").fetchone()[0]
    return {"events": out, "last_id": last}


# --------------------------------------------------------------------- push

class PushRegistration(BaseModel):
    expo_push_token: str = Field(min_length=10, max_length=200, pattern=r"^(Exponent|Expo)PushToken\[.+\]$")
    favorite_team_id: int | None = None
    lang: str | None = None
    # switched-on notification types (see push.ALL_TYPES); omitted = every favorite-team alert (old apps)
    types: list[str] | None = Field(default=None, max_length=20)


@router.post("/push/register")
def push_register(body: PushRegistration, request: Request, conn=Conn):
    if body.favorite_team_id is not None:
        _team_row(conn, body.favorite_team_id)
    if body.types is not None and not set(body.types) <= push.ALL_TYPES:
        raise HTTPException(422, f"unknown notification types: {sorted(set(body.types) - push.ALL_TYPES)}")
    push.register(conn, body.expo_push_token, body.favorite_team_id,
                  i18n.norm_lang(body.lang, request.app.state.settings.default_lang), body.types)
    conn.commit()
    return {"ok": True}


class PushUnregister(BaseModel):
    expo_push_token: str


@router.post("/push/unregister")
def push_unregister(body: PushUnregister, conn=Conn):
    conn.execute("DELETE FROM push_registrations WHERE token=?", (body.expo_push_token,))
    conn.commit()
    return {"ok": True}
