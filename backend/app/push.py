"""Expo push notifications for favorite teams. A no-op when nobody is registered."""
import logging
import sqlite3

import httpx

from .db import session
from .events import now_iso, render_event

log = logging.getLogger("acb.push")
CHUNK = 100  # Expo accepts up to 100 messages per request


def _targets(conn: sqlite3.Connection, ev: sqlite3.Row) -> list[sqlite3.Row]:
    teams = set()
    if ev["team_id"] is not None:
        teams.add(ev["team_id"])
    if ev["match_id"] is not None:
        m = conn.execute("SELECT home_id, away_id FROM matches WHERE id=?", (ev["match_id"],)).fetchone()
        if m:
            teams.update((m["home_id"], m["away_id"]))
    if not teams:
        return []
    marks = ",".join("?" * len(teams))
    return conn.execute(f"SELECT token, lang FROM push_registrations WHERE favorite_team_id IN ({marks})",
                        tuple(teams)).fetchall()


async def send_pending(db_path, client: httpx.AsyncClient, url: str, max_age_seconds: int = 3600) -> int:
    """Send notifications for events not yet notified. Returns the number of messages sent."""
    with session(db_path) as conn:
        if conn.execute("SELECT 1 FROM push_registrations LIMIT 1").fetchone() is None:
            # nobody to notify: mark as handled so future registrants do not get old events
            conn.execute("UPDATE events SET notified=1 WHERE notified=0")
            return 0
        events = conn.execute("SELECT * FROM events WHERE notified=0 ORDER BY id LIMIT 200").fetchall()
        messages, event_ids = [], []
        for ev in events:
            event_ids.append(ev["id"])
            for reg in _targets(conn, ev):
                text = render_event(ev, reg["lang"])
                messages.append({
                    "to": reg["token"], "sound": "default", "title": text["title"], "body": text["body"],
                    "data": {"event_id": ev["id"], "type": ev["type"], "match_id": ev["match_id"],
                             "team_id": ev["team_id"]},
                })
    if not event_ids:
        return 0

    sent, failed, dead = 0, False, []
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
            log.warning("Expo push failed (%s); will retry", e)
    with session(db_path) as conn:
        if dead:
            conn.executemany("DELETE FROM push_registrations WHERE token=?", [(t,) for t in dead])
        if not failed:
            conn.executemany("UPDATE events SET notified=1 WHERE id=?", [(i,) for i in event_ids])
        else:  # keep retrying recent events, drop stale ones
            conn.execute("UPDATE events SET notified=1 WHERE notified=0 AND created_at < "
                         "strftime('%Y-%m-%dT%H:%M:%SZ','now',?)", (f"-{int(max_age_seconds)} seconds",))
    return sent


def register(conn: sqlite3.Connection, token: str, team_id: int, lang: str) -> None:
    now = now_iso()
    conn.execute(
        "INSERT INTO push_registrations(token,favorite_team_id,lang,created_at,updated_at) VALUES (?,?,?,?,?)"
        " ON CONFLICT(token) DO UPDATE SET favorite_team_id=excluded.favorite_team_id,"
        " lang=excluded.lang, updated_at=excluded.updated_at", (token, team_id, lang, now, now))
