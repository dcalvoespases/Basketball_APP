"""Nightly sweep for players marked as injured: has any of them played or been reported back?

A player is "injured" because the latest article about him says so (see api.injury_status). Nothing in the ACB data says
he is back when he returns in another competition, or when no article announces it. Every night this looks for evidence,
cheapest first:
  1. our own ACB box scores: he played minutes after the injury news,
  2. EuroLeague / EuroCup box scores (public statistics service): he played minutes for his club there,
  3. Google News: a recent headline saying he is back.
Evidence is stored in player_clearances; an injury article older than the evidence no longer marks him injured, a newer
one (a new injury) does."""
import logging
import re
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from urllib.parse import quote
from xml.etree import ElementTree
from zoneinfo import ZoneInfo

import httpx

from . import classify
from .db import session
from .fetcher import OfflineError
from .sync import Ctx, _iso, _now

log = logging.getLogger("acb.recovery")

EURO_GAMES = "https://api-live.euroleague.net/v2/competitions/{c}/seasons/{c}{y}/games"
EURO_STATS = "https://api-live.euroleague.net/v2/competitions/{c}/seasons/{c}{y}/games/{g}/stats"
EURO_NAMES = {"E": "EuroLeague", "U": "EuroCup"}
NEWS_SEARCH = "https://news.google.com/rss/search?q={q}%20when:{d}d&hl=es&gl=ES&ceid=ES:es"
MAX_GAMES_PER_PLAYER = 4  # the most recent games of his club since the injury are enough to find a return
_BACK = re.compile(r"alta m[eé]dica|recibe el alta|reaparece|torna a", re.I)  # a clear "he is back", even without an injury word


def euro_season_year(now: datetime) -> int:
    """The EuroLeague season code year: the 2026-27 season is E2026 (it starts in July)."""
    return now.year if now.month >= 7 else now.year - 1


def seconds_until(hour: int, now: datetime) -> float:
    """Seconds from `now` to the next time the clocks in Madrid show that hour (also right when they change for summer or winter)."""
    local = now.astimezone(ZoneInfo("Europe/Madrid"))
    nxt = local.replace(hour=hour, minute=0, second=0, microsecond=0)
    if nxt <= local:
        nxt += timedelta(days=1)
    return max(1.0, (nxt.astimezone(timezone.utc) - now).total_seconds())


def same_person(first: str | None, last: str | None, euro_name: str | None) -> bool:
    """'BRIZUELA, DARIO' (the statistics service) against first and last name as the ACB lists him."""
    sur, _, giv = (euro_name or "").partition(",")
    s, g, l, f = classify.norm(sur), classify.norm(giv), classify.norm(last or ""), classify.norm(first or "")
    if len(s) < 3 or len(l) < 3 or not (l in s or s in l):
        return False
    if not f or not g:
        return True  # same club, same surname: enough when a first name is missing
    a, b = f.split()[0], g.split()[0]
    return a == b or a.startswith(b) or b.startswith(a)


def _played(minutes: str | None) -> bool:
    return bool(minutes) and minutes.strip() not in ("", "0", "0:00", "00:00")


def candidates(conn, now: datetime, window_days: int) -> list[dict]:
    """Players whose latest relevant article is an injury and that no earlier sweep has already cleared."""
    since = _iso(now - timedelta(days=window_days))
    rows = conn.execute(
        "SELECT n.player_id, n.published_at, n.title, n.category, n.recovery, p.first_name, p.last_name, p.name, p.team_id"
        " FROM news n JOIN players p ON p.id=n.player_id"
        " WHERE n.player_id IS NOT NULL AND n.published_at>=? AND (n.category='injury' OR n.recovery=1)"
        " ORDER BY n.published_at DESC", (since,)).fetchall()
    cleared = {r[0]: r[1] for r in conn.execute("SELECT player_id, MAX(evidence_at) FROM player_clearances GROUP BY player_id")}
    seen, out = set(), []
    for r in rows:
        if r["player_id"] in seen:
            continue
        seen.add(r["player_id"])
        if r["category"] == "injury" and not r["recovery"] and r["team_id"] is not None \
                and cleared.get(r["player_id"], "") < r["published_at"]:
            out.append(dict(r))
    return out


def _acb_evidence(conn, c: dict) -> dict | None:
    r = conn.execute(
        "SELECT m.start_utc, g.minutes FROM player_games g JOIN matches m ON m.id=g.match_id"
        " WHERE g.player_id=? AND m.start_utc>? ORDER BY m.start_utc DESC", (c["player_id"], c["published_at"])).fetchall()
    for g in r:
        if _played(g["minutes"]):
            return {"source": "acb", "evidence_at": g["start_utc"], "detail": f"played {g['minutes']} in an ACB game", "url": None}
    return None


async def _euro_games(ctx: Ctx, now: datetime) -> list[dict]:
    """Played games of the EuroLeague and the EuroCup this season: code, competition, date, both club names."""
    out = []
    for comp in EURO_NAMES:
        try:
            data = await _json(ctx, EURO_GAMES.format(c=comp, y=euro_season_year(now)), ttl=600)
        except OfflineError:
            raise
        except Exception as e:  # one competition down must not stop the others
            log.warning("%s games unavailable: %s", EURO_NAMES[comp], e)
            continue
        for g in data.get("data", []):
            if g.get("played"):
                out.append({"comp": comp, "code": g["gameCode"], "at": _iso_euro(g), "clubs": (
                    classify.norm(g["local"]["club"]["name"]), classify.norm(g["road"]["club"]["name"]))})
    return out


def _iso_euro(g: dict) -> str:
    d = g.get("utcDate") or g.get("date") or ""
    return d[:19] + "Z" if d else ""


async def _json(ctx: Ctx, url: str, ttl: float):
    import json
    return json.loads(await ctx.fetcher.get(url, ttl=ttl))


async def _euro_evidence(ctx: Ctx, games: list[dict], c: dict, aliases: set[str], now: datetime) -> dict | None:
    mine = [g for g in games if g["at"] > c["published_at"] and any(a in club for a in aliases for club in g["clubs"])]
    for g in sorted(mine, key=lambda x: x["at"], reverse=True)[:MAX_GAMES_PER_PLAYER]:
        try:
            stats = await _json(ctx, EURO_STATS.format(c=g["comp"], y=euro_season_year(now), g=g["code"]), ttl=3600)
        except OfflineError:
            raise
        except Exception as e:
            log.warning("box score %s %s unavailable: %s", g["comp"], g["code"], e)
            continue
        for side in ("local", "road"):
            for p in stats.get(side, {}).get("players", []):
                if same_person(c["first_name"], c["last_name"], p["player"]["person"]["name"]) and (p["stats"].get("timePlayed") or 0) > 0:
                    mins = round(p["stats"]["timePlayed"] / 60)
                    return {"source": EURO_NAMES[g["comp"]].lower(), "evidence_at": g["at"],
                            "detail": f"played {mins} min in the {EURO_NAMES[g['comp']]}", "url": None}
    return None


async def _news_evidence(ctx: Ctx, c: dict, now: datetime) -> dict | None:
    days = max(2, min(14, (now - datetime.strptime(c["published_at"], "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc)).days + 1))
    xml = await ctx.fetcher.get(NEWS_SEARCH.format(q=quote(f'"{c["name"]}"'), d=days), ttl=600)
    last = classify.norm(c["last_name"] or c["name"])
    for item in ElementTree.fromstring(xml).iter("item"):
        title = item.findtext("title") or ""
        try:
            at = _iso(parsedate_to_datetime(item.findtext("pubDate") or "").astimezone(timezone.utc))
        except (TypeError, ValueError):
            continue
        if at <= c["published_at"] or last not in classify.norm(title):
            continue
        cat, recovery = classify.classify(title)
        if (cat == "injury" and recovery) or _BACK.search(title):
            return {"source": "news", "evidence_at": at, "detail": title[:200], "url": item.findtext("link")}
    return None


async def sweep_recoveries(ctx: Ctx) -> int:
    """One pass over every player still marked injured. Returns how many were cleared."""
    now = _now()
    with session(ctx.db_path) as conn:
        todo = candidates(conn, now, ctx.settings.injury_window_days)
        teams = {r["id"]: dict(r) for r in conn.execute("SELECT * FROM teams")}
    if not todo:
        return 0
    games = None
    cleared = 0
    for c in todo:
        ev = None
        with session(ctx.db_path) as conn:
            ev = _acb_evidence(conn, c)
        aliases = classify.team_aliases(teams[c["team_id"]]) if c["team_id"] in teams else set()
        try:
            if not ev and aliases:
                games = games if games is not None else await _euro_games(ctx, now)
                ev = await _euro_evidence(ctx, games, c, aliases, now)
            if not ev:
                ev = await _news_evidence(ctx, c, now)
        except OfflineError:
            raise
        except (httpx.HTTPError, ElementTree.ParseError, KeyError, ValueError) as e:  # a source down: try again tomorrow
            log.warning("recovery check for %s failed: %s: %s", c["name"], type(e).__name__, e)
            continue
        if ev:
            with session(ctx.db_path) as conn:
                conn.execute("INSERT OR IGNORE INTO player_clearances(player_id, evidence_at, source, detail, url, checked_at)"
                             " VALUES (?,?,?,?,?,?)", (c["player_id"], ev["evidence_at"], ev["source"], ev["detail"], ev["url"], _iso(now)))
            cleared += 1
            log.info("%s is no longer injured: %s", c["name"], ev["detail"])
    return cleared
