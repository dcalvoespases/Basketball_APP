"""Expo push notifications: favorite-team alerts, injuries and major league updates, filtered per device
by the types it switched on. A no-op when nobody is registered."""
import json
import logging
import sqlite3

import httpx

from .db import session
from .events import now_iso, render_event

log = logging.getLogger("acb.push")
CHUNK = 100  # Expo accepts up to 100 messages per request


# Notification types a device can switch on. Team ones follow the favorite team; league ones go to everyone
# who wants them. "injury_all" = injuries of every team; "round_done" also covers "new_leader".
TEAM_TYPES = {"match_start", "quarter_end", "match_end", "top_player", "trade", "injury", "team_news"}
LEAGUE_TYPES = {"injury_all", "round_done", "copa_set", "coach"}
ALL_TYPES = TEAM_TYPES | LEAGUE_TYPES
LEGACY_TYPES = {"match_start", "quarter_end", "match_end", "top_player", "trade", "injury"}  # before switches


def wants(types: set[str], favorite: int | None, etype: str, teams: set[int]) -> bool:
    """Whether a device with these switches and favorite team gets an event of this type about these teams."""
    mine = favorite is not None and favorite in teams
    if etype in ("round_done", "new_leader"):
        return "round_done" in types
    if etype == "copa_set":
        return "copa_set" in types
    if etype == "coach":
        return "coach" in types or (mine and "team_news" in types)
    if etype == "injury":
        return "injury_all" in types or (mine and "injury" in types)
    return mine and etype in types


def _event_teams(conn: sqlite3.Connection, ev: sqlite3.Row) -> set[int]:
    teams = set()
    if ev["team_id"] is not None:
        teams.add(ev["team_id"])
    if ev["match_id"] is not None:
        m = conn.execute("SELECT home_id, away_id FROM matches WHERE id=?", (ev["match_id"],)).fetchone()
        if m:
            teams.update((m["home_id"], m["away_id"]))
    return teams


def _types(reg: sqlite3.Row) -> set[str]:
    return set(json.loads(reg["types_json"])) if reg["types_json"] else LEGACY_TYPES


async def send_pending(db_path, client: httpx.AsyncClient, url: str, max_age_seconds: int = 3600) -> int:
    """Send notifications for events not yet notified. Returns the number of messages sent."""
    with session(db_path) as conn:
        if conn.execute("SELECT 1 FROM push_registrations LIMIT 1").fetchone() is None:
            # nobody to notify: mark as handled so future registrants do not get old events
            conn.execute("UPDATE events SET notified=1 WHERE notified=0")
            return 0
        events = conn.execute("SELECT * FROM events WHERE notified=0 ORDER BY id LIMIT 200").fetchall()
        regs = conn.execute("SELECT token, lang, favorite_team_id, types_json FROM push_registrations").fetchall()
        messages, event_ids, seen = [], [], set()
        for ev in events:
            event_ids.append(ev["id"])
            teams = _event_teams(conn, ev)
            link = json.loads(ev["data_json"] or "{}").get("link")
            story = link or f"event:{ev['id']}"
            for reg in regs:
                # one story tagged with two teams makes two events: a device gets it once
                if (reg["token"], story) in seen or not wants(_types(reg), reg["favorite_team_id"], ev["type"], teams):
                    continue
                seen.add((reg["token"], story))
                text = render_event(ev, reg["lang"])
                messages.append({
                    "to": reg["token"], "sound": "default", "title": text["title"], "body": text["body"],
                    "data": {"event_id": ev["id"], "type": ev["type"], "match_id": ev["match_id"],
                             "team_id": ev["team_id"], "link": link},  # a news alert opens its article
                })
    if not event_ids:
        return 0

    sent, failed, dead, failed_events = 0, False, [], set()
    for i in range(0, len(messages), CHUNK):
        chunk = messages[i:i + CHUNK]
        try:
            resp = await client.post(url, json=chunk, headers={"Accept": "application/json"}, timeout=20)
            resp.raise_for_status()
            sent += len(chunk)
            for msg, ticket in zip(chunk, resp.json().get("data", [])):
                if (ticket.get("details") or {}).get("error") == "DeviceNotRegistered":
                    dead.append(msg["to"])
        except (httpx.HTTPError, ValueError) as e:
            failed = True
            failed_events.update(msg["data"]["event_id"] for msg in chunk)  # only these are retried; the rest went out
            log.warning("Expo push failed (%s); will retry", e)
    with session(db_path) as conn:
        if dead:
            conn.executemany("DELETE FROM push_registrations WHERE token=?", [(t,) for t in dead])
        conn.executemany("UPDATE events SET notified=1 WHERE id=?", [(i,) for i in event_ids if i not in failed_events])
        if failed:  # keep retrying recent events whose messages failed, drop stale ones
            conn.execute("UPDATE events SET notified=1 WHERE notified=0 AND created_at < "
                         "strftime('%Y-%m-%dT%H:%M:%SZ','now',?)", (f"-{int(max_age_seconds)} seconds",))
    return sent


def register(conn: sqlite3.Connection, token: str, team_id: int | None, lang: str,
             types: list[str] | None = None) -> None:
    """Create or update a device. types=None keeps the old behaviour (every favorite-team alert)."""
    now = now_iso()
    types_json = json.dumps(sorted(set(types) & ALL_TYPES)) if types is not None else None
    conn.execute(
        "INSERT INTO push_registrations(token,favorite_team_id,lang,types_json,created_at,updated_at)"
        " VALUES (?,?,?,?,?,?) ON CONFLICT(token) DO UPDATE SET favorite_team_id=excluded.favorite_team_id,"
        " lang=excluded.lang, types_json=excluded.types_json, updated_at=excluded.updated_at",
        (token, team_id, lang, types_json, now, now))
