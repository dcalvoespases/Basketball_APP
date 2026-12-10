import asyncio
import json

import httpx

from app import push
from app.db import session
from app.events import now_iso

URL = "https://expo.test/send"
TOKEN = "ExponentPushToken[abcdefghijk]"


def run_send(ctx, handler):
    async def go():
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as c:
            return await push.send_pending(ctx.db_path, c, URL)
    return asyncio.run(go())


def add_event(conn, key="match_end:105375", team_id=None, match_id=105375):
    conn.execute("INSERT INTO events(key,type,match_id,team_id,data_json,created_at,notified)"
                 " VALUES (?,?,?,?,?,?,0)",
                 (key, "match_end", match_id, team_id,
                  json.dumps({"home": "Surne Bilbao", "away": "Kids&Us Manresa", "home_score": 107,
                              "away_score": 92}), now_iso()))


def test_noop_without_registrations_never_calls_http(ctx):
    with session(ctx.db_path) as conn:
        add_event(conn)

    def boom(request):
        raise AssertionError("no HTTP call expected")

    assert run_send(ctx, boom) == 0
    with session(ctx.db_path) as conn:  # handled, so a later registrant does not get stale pushes
        assert conn.execute("SELECT notified FROM events").fetchone()[0] == 1


def test_sends_localized_message_to_favorite_team_fans_only(seeded):
    with session(seeded.db_path) as conn:
        conn.execute("DELETE FROM events")
        push.register(conn, TOKEN, 4475, "es")                                   # plays in the match
        push.register(conn, "ExponentPushToken[otherfan0000]", 4476, "en")       # does not
        add_event(conn)
    sent_payloads = []

    def handler(request):
        sent_payloads.extend(json.loads(request.content))
        return httpx.Response(200, json={"data": [{"status": "ok"}]})

    assert run_send(seeded, handler) == 1
    msg = sent_payloads[0]
    assert msg["to"] == TOKEN and msg["title"] == "Final del partido" and msg["body"] == "Surne Bilbao 107 - 92 Kids&Us Manresa"
    with session(seeded.db_path) as conn:
        assert conn.execute("SELECT notified FROM events").fetchone()[0] == 1
    assert run_send(seeded, handler) == 0 and len(sent_payloads) == 1  # not sent twice


def test_failed_send_keeps_event_for_retry_and_dead_tokens_are_removed(seeded):
    with session(seeded.db_path) as conn:
        conn.execute("DELETE FROM events")
        push.register(conn, TOKEN, 4475, "en")
        add_event(conn)
    assert run_send(seeded, lambda r: httpx.Response(500)) == 0
    with session(seeded.db_path) as conn:
        assert conn.execute("SELECT notified FROM events").fetchone()[0] == 0  # recent event kept for retry

    dead = lambda r: httpx.Response(200, json={"data": [{"status": "error", "details": {"error": "DeviceNotRegistered"}}]})  # noqa: E731
    run_send(seeded, dead)
    with session(seeded.db_path) as conn:
        assert conn.execute("SELECT COUNT(*) FROM push_registrations").fetchone()[0] == 0
