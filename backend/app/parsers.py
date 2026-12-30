"""Parsers for acb.com pages and news feeds. Each one validates the shape it needs and raises
SchemaError when ACB changed it, so callers can keep serving the last good data."""
import re
import xml.etree.ElementTree as ET
from collections import defaultdict
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from typing import Any

from .rsc import Page
from .zones import classify_shot


class SchemaError(Exception):
    """The page no longer has the structure this parser expects."""


def _need(cond: bool, msg: str) -> None:
    if not cond:
        raise SchemaError(msg)


def _is_list_of(key: str):
    return lambda v: isinstance(v, list) and bool(v) and isinstance(v[0], dict) and key in v[0]


def team_from(t: dict) -> dict:
    _need(isinstance(t, dict) and "id" in t and "fullName" in t, "team object")
    return {
        "id": t["id"],
        "club_id": t.get("clubId"),
        "name": t["fullName"],
        "short_name": t.get("shortName") or t["fullName"],
        "abbr": t.get("abbreviatedName"),
        "color": t.get("displayColor") or t.get("primaryColorHex"),
        "text_color": t.get("displayTextColor") or t.get("textColorHex"),
        "logo": t.get("logo"),
        "logo_alt": t.get("secondaryLogo"),
    }


# ---------------------------------------------------------------- standings

def _streak(team_id: int, rounds: list[dict]) -> tuple[str | None, int]:
    results = []
    for r in rounds:
        m = (r or {}).get("matchData") or {}
        if m.get("matchStatus") != "FINALIZED" or m.get("homeScore") is None:
            continue
        home = (m.get("homeTeam") or {}).get("id") == team_id
        mine, theirs = (m["homeScore"], m["awayScore"]) if home else (m["awayScore"], m["homeScore"])
        results.append((m.get("startDateTime") or "", "W" if mine > theirs else "L"))
    results.sort()
    if not results:
        return None, 0
    kind, n = results[-1][1], 0
    for _, res in reversed(results):
        if res != kind:
            break
        n += 1
    return kind, n


def parse_standings(html: str) -> list[dict]:
    page = Page(html)
    data = page.get("standings", _is_list_of("position"))
    _need(data is not None, "standings list not found")
    out = []
    for row in data:
        _need({"team", "position", "matchesPlayed", "wins", "losses"} <= row.keys(), "standings row keys")
        team = team_from(row["team"])
        kind, n = _streak(team["id"], row.get("rounds") or [])
        out.append({
            "team": team,
            "position": row["position"],
            "played": row["matchesPlayed"],
            "wins": row["wins"],
            "losses": row["losses"],
            "points_for": row.get("pointsFor"),
            "points_against": row.get("pointsAgainst"),
            "plus_minus": row.get("plusMinus"),
            "home_wins": row.get("localBalanceWins"),
            "home_losses": row.get("localBalanceLosses"),
            "away_wins": row.get("awayBalanceWins"),
            "away_losses": row.get("awayBalanceLosses"),
            "streak_type": kind,
            "streak_count": n,
        })
    return out


# ----------------------------------------------------------------- calendar

def parse_calendar(html: str) -> list[dict]:
    page = Page(html)
    rounds = page.get("rounds", _is_list_of("matches"))
    _need(rounds is not None, "calendar rounds not found")
    out = []
    for rnd in rounds:
        for m in rnd["matches"]:
            _need({"id", "homeTeam", "awayTeam", "startDateTime", "matchStatus"} <= m.keys(), "match keys")
            if not (m["homeTeam"] and m["awayTeam"]):
                continue  # not yet decided (playoff placeholders)
            out.append({
                "id": m["id"],
                "round": rnd.get("roundNumber"),
                "home": team_from(m["homeTeam"]),
                "away": team_from(m["awayTeam"]),
                "home_score": m.get("homeTeamScore"),
                "away_score": m.get("awayTeamScore"),
                "start_utc": m["startDateTime"],
                "status": m["matchStatus"],
                "quarter": m.get("currentQuarter"),
            })
    _need(bool(out), "calendar has no matches")
    return out


# -------------------------------------------------------------------- teams

def parse_teams_list(html: str) -> list[dict]:
    """The 18 teams plus the URL slug of each team page (needed to open it)."""
    page = Page(html)
    teams = page.get("teams", _is_list_of("fullName"))
    _need(teams is not None, "teams list not found")
    slugs = {int(cid): slug for slug, cid in re.findall(r'/es/liga/equipos/([a-z0-9-]+?)-(\d+)(?=["?\\])', html)}
    out = []
    for t in teams:
        d = team_from(t)
        d["slug"] = slugs.get(d["club_id"])
        out.append(d)
    return out


def parse_team_page(html: str) -> dict:
    page = Page(html)
    club = page.get("club", lambda v: isinstance(v, dict) and "stadiumName" in v)
    roster = page.get("currentRosterLite", lambda v: isinstance(v, dict) and "players" in v)
    _need(club is not None, "team club info not found")
    _need(roster is not None, "team roster not found")
    social = {k: club.get(k) for k in ("instagramUrl", "twitterUrl", "facebookUrl", "youtubeUrl", "tikTokUrl")
              if club.get(k)}
    players = []
    for p in roster["players"]:
        _need("id" in p, "roster player id")
        players.append(_player_basic(p))
    return {
        "team": team_from(club["team"]) if club.get("team") else None,
        "stadium": {
            "name": club.get("stadiumName"),
            "address": club.get("stadiumAddress"),
            "capacity": club.get("stadiumCapacity"),
            "photo": club.get("stadiumPhotoUrl"),
        },
        "founded": club.get("foundationYear"),
        "web_url": club.get("webUrl"),
        "ticketing_url": club.get("ticketingUrl"),
        "social": social,
        "players": players,
    }


def parse_team_stats_page(html: str) -> dict[int, dict]:
    """Season stats of every player of one team (the team's "estadisticas" page), keyed by player id, in the same
    shape as a player page's stats: one request fills the whole roster instead of one per player."""
    page = Page(html)
    stats = page.get("teamStats", lambda v: isinstance(v, dict) and isinstance(v.get("players"), list))
    _need(stats is not None, "team stats not found")
    out = {}
    for e in stats["players"]:
        p = e.get("player") if isinstance(e, dict) else None
        if isinstance(p, dict) and "id" in p and isinstance(e.get("averages"), dict):
            out[p["id"]] = {"totals": e.get("totals"), "averages": e.get("averages"), "per40": e.get("per40")}
    return out


def parse_squad_page(html: str) -> list[dict]:
    """The full squad (the team's "plantilla" page). The team page's roster is a shortened list that leaves out
    players who are still in the club, so this is the source of truth; players without an active licence are left out."""
    page = Page(html)
    roster = page.get("currentRoster", lambda v: isinstance(v, dict) and isinstance(v.get("players"), list))
    _need(roster is not None, "team squad not found")
    out = []
    for e in roster["players"]:
        p = e.get("player") if isinstance(e, dict) else None
        _need(isinstance(p, dict) and "id" in p, "squad player id")
        if e.get("isLicenseActive") is not False:
            out.append(_player_basic(p))
    return out


def _player_basic(p: dict) -> dict:
    return {
        "id": p["id"],
        "name": p.get("nickname") or p.get("firstInitialAndLastName"),
        "first_name": p.get("firstName"),
        "last_name": p.get("lastName"),
        "number": p.get("shirtNumber"),
        "position_raw": p.get("gameRole"),
        "photo": p.get("headshotImageUrl"),
        "photo_transparent": p.get("headshotImageNoBackgroundUrl"),
    }


# ------------------------------------------------------------------- player

def parse_player_page(html: str) -> dict:
    page = Page(html)
    pd = page.get("playerData", lambda v: isinstance(v, dict) and "player" in v)
    _need(pd is not None, "playerData not found")
    stats = page.get("playerCompetitionSeasonStats", lambda v: isinstance(v, dict) and "averages" in v)
    bio = {
        "birth_date": pd.get("birthDate"),
        "birth_place": pd.get("birthPlace"),
        "nationality": pd.get("nationality"),
        "height_m": pd.get("height"),
        "instagram": pd.get("instagram"),
        "twitter": pd.get("twitter"),
    }
    return {
        "player": _player_basic(pd["player"]),
        "team_id": (pd.get("currentTeam") or {}).get("id"),
        "bio": bio,
        "stats": {"totals": stats.get("totals"), "averages": stats.get("averages"),
                  "per40": stats.get("per40")} if stats else None,
    }


# -------------------------------------------------------------------- match

def _int(v: Any) -> int | None:
    try:
        return int(v)
    except (TypeError, ValueError):
        return None


def _counters(header: dict, comparative: dict | None) -> dict | None:
    """Scoreboard counters per side: team fouls in this quarter, and timeouts taken out of those allowed in this
    half (FIBA: 2 in the first, 3 in the second, 1 per overtime). A number the page does not give is None."""
    q = header.get("currentQuarter")
    if not q:
        return None
    span, allowed = ((1, 2), 2) if q <= 2 else ((3, 4), 3) if q <= 4 else ((q,), 1)
    taken = [(p.get("stats") or {}).get("timeOuts") or {} for p in (comparative or {}).get("statsByQuarters") or []
             if p.get("quarter") in span]
    out = {}
    for side in ("home", "away"):
        counts = [n for t in taken if (n := _int((t.get(side) or {}).get("title"))) is not None]
        out[side] = {"fouls": _int(header.get(f"current{side.capitalize()}Bonus")),
                     "timeouts": sum(counts) if counts else None, "timeouts_max": allowed}
    return out


def parse_match_page(html: str) -> dict:
    page = Page(html)
    h = page.get("initialMatchHeader", lambda v: isinstance(v, dict) and "status" in v)
    _need(h is not None, "initialMatchHeader not found")
    _need({"matchId", "currentHomeScore", "currentAwayScore", "teams"} <= h.keys(), "match header keys")
    home_id, away_id = h["teams"]["home"]["id"], h["teams"]["away"]["id"]
    header = {
        "match_id": h["matchId"],
        "start_utc": h.get("start"),
        "status": h["status"],
        "quarter": h.get("currentQuarter"),
        "home_score": h["currentHomeScore"],
        "away_score": h["currentAwayScore"],
        "time_left": h.get("timeLeft"),
        "quarter_scores": [
            {"quarter": q["quarter"], "home": q["home"], "away": q["away"]} for q in h.get("quarterScores") or []
        ],
        "home_team_id": home_id,
        "away_team_id": away_id,
        "counters": _counters(h, page.get("initialMatchStatsComparative", lambda v: isinstance(v, dict) and "statsByQuarters" in v)),
    }

    players = []
    lineup = page.get("initialMatchLineup", lambda v: isinstance(v, dict) and "homeTeam" in v)
    if lineup:
        for side, tid in (("homeTeam", home_id), ("awayTeam", away_id)):
            for p in (lineup.get(side) or {}).get("players") or []:
                st = p.get("playerStats") or {}
                pl = p.get("player") or {}
                players.append({
                    "player_id": p["id"],
                    "team_id": tid,
                    "name": pl.get("nickname") or p.get("firstInitialAndLastName"),
                    "number": p.get("shirtNumber"),
                    "photo": p.get("headshotImageUrl"),
                    "minutes": st.get("minutes"),
                    "points": _int(st.get("points")),
                    "rebounds": _int(st.get("rebounds")),
                    "assists": _int(st.get("assists")),
                    "fouls": _int(st.get("personalFouls")),
                    "plus_minus": _int(st.get("plusMinus")),
                    "valuation": _int(st.get("valoration")),
                })

    shots = []
    shotmap = page.get("initialShotmap", lambda v: isinstance(v, dict) and "shots" in v)
    if shotmap:
        for s in shotmap["shots"]:
            if s.get("playerLicenseId") is None or s.get("posX") is None:
                continue
            pts = s.get("points") or 0
            dunk = bool(s.get("isDunk"))
            shots.append({
                "shot_id": s["id"],
                "player_id": s["playerLicenseId"],
                "team_id": home_id if s.get("isHome") else away_id,
                "x": s["posX"], "y": s["posY"],
                "made": 1 if s.get("isMade") else 0,
                "points": pts,
                "quarter": s.get("quarter"), "minute": s.get("minute"), "second": s.get("second"),
                "play_type": s.get("playType"),
                "is_dunk": 1 if dunk else 0,
                "zone": classify_shot(s["posX"], s["posY"], pts, dunk),
            })
    return {"header": header, "players": players, "shots": shots}


def _box(d: dict) -> dict:
    """One player's or one team's totals from a live.acb.com statistics block."""
    g = lambda k: _int(d.get(k)) or 0  # noqa: E731
    return {
        "points": g("points"), "rebounds": g("totalRebounds"), "off_rebounds": g("offRebounds"),
        "assists": g("assists"), "steals": g("steals"), "blocks": g("blocks"), "turnovers": g("turnovers"),
        "fouls": g("personalFouls"), "plus_minus": _int(d.get("plusMinus")), "rating": _int(d.get("rating")),
        "fg2": [g("twoPointersMade"), g("twoPointersAttempted")],
        "fg3": [g("threePointersMade"), g("threePointersAttempted")],
        "ft": [g("freeThrowsMade"), g("freeThrowsAttempted")],
        "fg": [g("twoPointersMade") + g("threePointersMade"), g("twoPointersAttempted") + g("threePointersAttempted")],
    }


def parse_statistics_page(html: str) -> dict:
    """Full box score of one match (live or final): team totals and every dressed player, with who is on
    court and who started. Keyed by team id."""
    s = Page(html).get("initialStatistics", lambda v: isinstance(v, dict) and "teamBoxscores" in v)
    _need(s is not None, "initialStatistics not found")
    out = {}
    for tb in s["teamBoxscores"]:
        full = next((p["stats"] for p in tb.get("statsByPeriods") or [] if p.get("quarter") == 0), None)
        _need(full is not None and "total" in full, "statistics totals")
        players = []
        for p in full.get("players") or []:
            pl = p.get("player") or {}
            players.append({
                "player_id": pl.get("id"), "name": pl.get("nickname") or pl.get("firstInitialAndLastName"),
                "number": pl.get("shirtNumber"), "photo": pl.get("headshotImageUrl"),
                "on_court": bool(p.get("onCourt")), "started": bool(p.get("isStarted")),
                "minutes": p.get("playTime"), **_box(p),
            })
        out[tb["team"]["id"]] = {"totals": _box(full["total"]), "players": players, "coach": tb.get("headCoach")}
    return out


def aggregate_player_shots(shots: list[dict]) -> dict[int, dict]:
    """Per-player FG/2P/3P totals and per-quarter splits from the raw shots of one match."""
    out: dict[int, dict] = {}
    for s in shots:
        a = out.setdefault(s["player_id"], {
            "fgm": 0, "fga": 0, "tpm": 0, "tpa": 0, "twm": 0, "twa": 0, "shot_points": 0, "quarters": {}})
        q = a["quarters"].setdefault(str(s["quarter"]), {"fgm": 0, "fga": 0, "tpm": 0, "tpa": 0, "points": 0})
        three = s["points"] == 3
        for d in (a, q):
            d["fga"] += 1
            d["fgm"] += s["made"]
            if three:
                d["tpa"] += 1
                d["tpm"] += s["made"]
        if not three:
            a["twa"] += 1
            a["twm"] += s["made"]
        if s["made"]:
            a["shot_points"] += s["points"]
            q["points"] += s["points"]
    return out


def top_scorer(players: list[dict], team_id: int) -> dict | None:
    mine = [p for p in players if p["team_id"] == team_id and p["points"] is not None]
    if not mine:
        return None
    best = max(mine, key=lambda p: (p["points"], p["valuation"] or 0))
    return best if best["points"] > 0 else None


# --------------------------------------------------------------------- news

def _iso(dt: datetime | None) -> str | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _parse_date(text: str | None) -> str | None:
    if not text:
        return None
    text = text.strip()
    try:
        return _iso(parsedate_to_datetime(text))
    except (TypeError, ValueError):
        pass
    try:
        return _iso(datetime.fromisoformat(text.replace("Z", "+00:00")[:32]))
    except ValueError:
        return None


def _local(tag: str) -> str:
    return tag.rsplit("}", 1)[-1]


_IMG = re.compile(r'<img[^>]+src=["\']([^"\']+)', re.I)


def _safe_xml(xml_text, source: str):
    """Parse feed XML; refuse DOCTYPE/ENTITY declarations (XXE / entity-expansion safety)."""
    raw = xml_text.encode("utf-8") if isinstance(xml_text, str) else xml_text
    raw = raw.lstrip()  # Eurohoops sends a blank line before the XML declaration, which XML does not allow
    if b"<!ENTITY" in raw or b"<!DOCTYPE" in raw[:2000].upper():
        raise SchemaError(f"{source}: DOCTYPE/ENTITY declarations are not accepted")
    try:
        return ET.fromstring(raw)
    except ET.ParseError as e:
        raise SchemaError(f"{source}: not valid XML: {e}") from e


def parse_rss(xml_text: str, source: str) -> list[dict]:
    """RSS/MRSS items -> {title, link, published_at, source, image, text}. `text` (title + tags) is only
    used for classification and is never stored."""
    root = _safe_xml(xml_text, source)
    items = []
    for it in root.iter("item"):
        d: dict[str, Any] = {"cats": []}
        image = None
        html_blob = ""
        for ch in it:
            tag = _local(ch.tag)
            if tag == "title":
                d["title"] = " ".join((ch.text or "").split())
            elif tag == "link":
                d["link"] = (ch.text or "").strip()
            elif tag == "pubDate":
                d["published_at"] = _parse_date(ch.text)
            elif tag == "description":
                d["description"] = ch.text or ""
                html_blob += ch.text or ""
            elif tag == "encoded":
                html_blob += ch.text or ""
            elif tag == "category":
                d["cats"].append((ch.text or "").strip())
            elif tag in ("content", "thumbnail") and ch.get("url") and not image:
                if tag == "thumbnail" or "image" in (ch.get("type") or ch.get("medium") or "image"):
                    image = ch.get("url")
            elif tag == "enclosure" and ch.get("url") and (ch.get("type") or "").startswith("image"):
                image = image or ch.get("url")
        if not image:
            m = _IMG.search(html_blob)
            image = m.group(1) if m else None
        if d.get("title") and d.get("link"):
            items.append({
                "title": d["title"], "link": d["link"], "published_at": d.get("published_at"),
                "source": source, "image": image,
                "text": " ".join([d["title"], *d["cats"]]),  # description is too noisy to classify on
            })
    return items


def parse_acb_sitemap(xml_text: str) -> list[dict]:
    root = _safe_xml(xml_text, "acb sitemap")
    items = []
    for url in root.iter():
        if _local(url.tag) != "url":
            continue
        link = title = date = None
        for el in url.iter():
            t = _local(el.tag)
            if t == "loc":
                link = (el.text or "").strip()
            elif t == "title":
                title = " ".join((el.text or "").split())
            elif t == "publication_date":
                date = _parse_date(el.text)
        if link and title:
            items.append({"title": title, "link": link, "published_at": date, "source": "ACB",
                          "image": None, "text": title})
    return items
