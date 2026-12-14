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


# ------------------------------------------------------- notification types

def test_wants_follows_switches_favorite_team_and_league_scope():
    team = {"match_end", "injury", "team_news"}
    assert push.wants(team, 1, "match_end", {1, 2})
    assert not push.wants(team, 3, "match_end", {1, 2})                 # not my team
    assert not push.wants({"injury"}, 1, "match_end", {1, 2})           # switched off
    assert push.wants({"injury"}, 1, "injury", {1})
    assert not push.wants({"injury"}, 5, "injury", {1})
    assert push.wants({"injury_all"}, None, "injury", {1})              # every team's injuries
    assert push.wants({"round_done"}, None, "new_leader", {1})          # league-wide, no team needed
    assert not push.wants({"coach"}, None, "round_done", {1})
    assert push.wants({"copa_set"}, None, "copa_set", set())
    assert push.wants({"coach"}, None, "coach", {7})
    assert push.wants({"team_news"}, 7, "coach", {7})                   # my team's coach news counts as team news
    assert not push.wants({"team_news"}, 8, "coach", {7})


def add_typed(conn, key, etype, team_id=None, data=None):
    conn.execute("INSERT INTO events(key,type,team_id,data_json,created_at,notified) VALUES (?,?,?,?,?,0)",
                 (key, etype, team_id, json.dumps(data or {}), now_iso()))


def test_league_updates_reach_devices_without_favorite_and_stories_are_sent_once(seeded):
    with session(seeded.db_path) as conn:
        conn.execute("DELETE FROM events")
        push.register(conn, TOKEN, None, "en", ["round_done", "injury_all"])
        push.register(conn, "ExponentPushToken[teamfan00000]", 4476, "en", ["injury", "team_news"])
        add_typed(conn, "round:11", "new_leader", 4476,
                  {"round": 11, "leader": "Real Madrid", "record": "11-0", "eighth": "Río Breogán", "eighth_record": "6-5"})
        story = {"headline": "X out for a month", "link": "https://example.test/inj"}
        add_typed(conn, "news:1:4476", "injury", 4476, story)          # same story tagged with two teams
        add_typed(conn, "news:1:4475", "injury", 4475, story)
        add_typed(conn, "news:2:4476", "team_news", 4476, {"team": "Real Madrid", "headline": "Open training"})
    sent = []

    def handler(request):
        batch = json.loads(request.content)
        sent.extend(batch)
        return httpx.Response(200, json={"data": [{"status": "ok"}] * len(batch)})

    run_send(seeded, handler)
    got = sorted((m["to"][-6:-1], m["title"]) for m in sent)
    assert got == [("00000", "Injury news"), ("00000", "Real Madrid"),
                   ("ghijk", "Injury news"), ("ghijk", "New leader: Real Madrid")]
    leader = next(m for m in sent if m["title"].startswith("New leader"))
    assert leader["body"] == "After round 11, Real Madrid is top at 11-0. Playoff line: Río Breogán (6-5)"


def test_old_registrations_are_migrated_and_keep_receiving_team_alerts(tmp_path):
    import sqlite3
    from app.db import init_db
    db = tmp_path / "old.db"
    c = sqlite3.connect(db)
    c.executescript("CREATE TABLE push_registrations (token TEXT PRIMARY KEY, favorite_team_id INTEGER NOT NULL,"
                    " lang TEXT NOT NULL DEFAULT 'en', created_at TEXT, updated_at TEXT);"
                    "INSERT INTO push_registrations VALUES ('ExponentPushToken[old]', 4476, 'es', 'x', 'x');")
    c.commit()
    c.close()
    init_db(db)
    with session(db) as conn:
        row = conn.execute("SELECT * FROM push_registrations").fetchone()
        assert (row["token"], row["favorite_team_id"], row["types_json"]) == ("ExponentPushToken[old]", 4476, None)
        assert push._types(row) == push.LEGACY_TYPES
        push.register(conn, "ExponentPushToken[new]", None, "en", ["copa_set"])  # favorite now optional


def test_news_push_carries_the_article_link(seeded):
    link = "https://acb.com/es/liga/noticias/example-story-1"
    with session(seeded.db_path) as conn:
        conn.execute("DELETE FROM events")
        push.register(conn, TOKEN, 4476, "en", ["team_news"])
        conn.execute("INSERT INTO events(key,type,team_id,data_json,created_at,notified) VALUES (?,?,?,?,?,0)",
                     ("news:1:4476", "team_news", 4476,
                      json.dumps({"headline": "Story", "link": link, "team": "Real Madrid"}), now_iso()))
    sent = []

    def handler(request):
        sent.extend(json.loads(request.content))
        return httpx.Response(200, json={"data": [{"status": "ok"}]})

    assert run_send(seeded, handler) == 1
    assert sent[0]["data"]["link"] == link and sent[0]["data"]["team_id"] == 4476


def test_a_failed_chunk_only_retries_its_own_events(seeded, monkeypatch):
    monkeypatch.setattr(push, "CHUNK", 1)
    with session(seeded.db_path) as conn:
        conn.execute("DELETE FROM events")
        push.register(conn, TOKEN, 4476, "en", ["team_news"])
        for n in (1, 2):
            conn.execute("INSERT INTO events(key,type,team_id,data_json,created_at,notified) VALUES (?,?,?,?,?,0)",
                         (f"news:{n}:4476", "team_news", 4476,
                          json.dumps({"headline": f"S{n}", "link": f"https://example.test/{n}", "team": "Real Madrid"}), now_iso()))
    calls = []

    def handler(request):
        calls.append(1)
        if len(calls) == 2:  # the second chunk fails
            return httpx.Response(500)
        return httpx.Response(200, json={"data": [{"status": "ok"}]})

    run_send(seeded, handler)
    with session(seeded.db_path) as conn:
        done = {r["key"]: r["notified"] for r in conn.execute("SELECT key, notified FROM events")}
    assert done == {"news:1:4476": 1, "news:2:4476": 0}  # the delivered one is never sent twice
