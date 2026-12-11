"""Event creation (idempotent through a unique key) and localized rendering."""
import json
import sqlite3
from datetime import datetime, timedelta, timezone

from . import i18n
from .parsers import top_scorer

NOT_PLAYING = {"NOT_STARTED", "UNSCHEDULED", "POSTPONED", "SUSPENDED", "CANCELLED", "CANCELED"}
TODO = "TO DO: SEARCH INFORMATION"


def now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def match_state(status: str | None) -> str:
    s = (status or "").upper()
    if s == "FINALIZED":
        return "finished"
    if s in NOT_PLAYING:
        return "unscheduled" if s == "UNSCHEDULED" else "scheduled"
    return "live"


def insert_event(conn: sqlite3.Connection, key: str, type_: str, *, match_id=None, team_id=None,
                 player_id=None, data: dict | None = None, notified: bool = False,
                 created_at: str | None = None) -> bool:
    """Insert an event; returns False (and changes nothing) if the key already exists."""
    cur = conn.execute(
        "INSERT OR IGNORE INTO events(key,type,match_id,team_id,player_id,data_json,created_at,notified)"
        " VALUES (?,?,?,?,?,?,?,?)",
        (key, type_, match_id, team_id, player_id, json.dumps(data or {}, ensure_ascii=False),
         created_at or now_iso(), 1 if notified else 0))
    return cur.rowcount == 1


def compute_match_events(header: dict, players: list[dict], names: dict[int, str]) -> list[dict]:
    """Chronological list of the events that the given match state implies (stateless)."""
    mid = header["match_id"]
    status = header["status"]
    if match_state(status) == "scheduled" or match_state(status) == "unscheduled":
        return []
    home_id, away_id = header["home_team_id"], header["away_team_id"]
    base = {"home": names.get(home_id), "away": names.get(away_id),
            "home_team_id": home_id, "away_team_id": away_id}
    out = [{"key": f"match_start:{mid}", "type": "match_start", "team_id": None,
            "data": {**base, "home_score": 0, "away_score": 0}}]

    finished = match_state(status) == "finished"
    cur_q = header.get("quarter") or 0
    time_left = (header.get("time_left") or "").strip()
    cum_h = cum_a = 0
    for qs in sorted(header.get("quarter_scores") or [], key=lambda q: q["quarter"]):
        cum_h += qs["home"] or 0
        cum_a += qs["away"] or 0
        q = qs["quarter"]
        ended = q < cur_q or (q == cur_q and not finished and time_left in ("00:00", "0:00", "00:00.0"))
        if ended:
            data = {**base, "quarter": q, "home_score": cum_h, "away_score": cum_a}
            out.append({"key": f"quarter_end:{mid}:{q}", "type": "quarter_end", "team_id": None, "data": data})
            if q == 2:
                out.extend(_top_players(mid, players, base, names, "half"))
    if finished:
        out.append({"key": f"match_end:{mid}", "type": "match_end", "team_id": None,
                    "data": {**base, "quarter": cur_q, "home_score": header["home_score"],
                             "away_score": header["away_score"]}})
        out.extend(_top_players(mid, players, base, names, "final"))
    return out


def _top_players(mid: int, players: list[dict], base: dict, names: dict, stage: str) -> list[dict]:
    out = []
    for tid in (base["home_team_id"], base["away_team_id"]):
        best = top_scorer(players, tid)
        if best:
            out.append({"key": f"top_player:{mid}:{tid}:{stage}", "type": "top_player", "team_id": tid,
                        "player_id": best["player_id"],
                        "data": {**base, "stage": stage, "team": names.get(tid), "player": best["name"],
                                 "points": best["points"]}})
    return out


def _backfill_time(started_at: str, e: dict) -> str:
    """Approximate when an event happened, for a match first seen after it ended."""
    t = datetime.fromisoformat(started_at.replace("Z", "+00:00"))
    mins = {"match_start": 0, "quarter_end": 30 * (e["data"].get("quarter") or 0)}.get(e["type"], 120)
    return (t + timedelta(minutes=mins)).strftime("%Y-%m-%dT%H:%M:%SZ")


def store_match_events(conn: sqlite3.Connection, match_id: int, events: list[dict],
                       started_at: str | None = None) -> int:
    """Insert computed events. The first time a match is seen, older events are silent
    (no push), and everything is silent for a match that is already finished. A match first
    seen when already finished gets its events dated at match time (not now) and no half-time
    top scorer, which would only repeat the final box score."""
    first_seen = conn.execute("SELECT 1 FROM events WHERE match_id=? LIMIT 1", (match_id,)).fetchone() is None
    finished = any(e["type"] == "match_end" for e in events)
    backfill = first_seen and finished
    if backfill:
        events = [e for e in events if not e["key"].endswith(":half")]
    new = 0
    for i, e in enumerate(events):
        silent = first_seen and (finished or i < len(events) - 1)
        at = _backfill_time(started_at, e) if backfill and started_at else None
        if insert_event(conn, e["key"], e["type"], match_id=match_id, team_id=e.get("team_id"),
                        player_id=e.get("player_id"), data=e["data"], notified=silent, created_at=at):
            new += 1
    return new


# ---------------------------------------------------------------- rendering

def render_event(row: sqlite3.Row | dict, lang: str | None) -> dict:
    data = json.loads(row["data_json"] or "{}")
    etype = row["type"]
    params = {k: ("" if v is None else v) for k, v in data.items()}
    return {
        "title": i18n.t(f"event.{etype}.title", lang, **{"quarter": "", "team": "", **params}),
        "body": i18n.t(f"event.{etype}.body", lang, **{"headline": "", "player": "", "points": "",
                                                        "home": "", "away": "", "home_score": "",
                                                        "away_score": "", **params}),
        "data": data,
    }
