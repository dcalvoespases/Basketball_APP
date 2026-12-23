import asyncio
import json
from datetime import datetime, timezone

from app import recovery
from app.api import injury_status
from app.db import session

PID = 777001
INJURY_AT = "2026-12-10T10:00:00Z"
NOW = datetime(2026, 12, 18, 0, 0, tzinfo=timezone.utc)


def _setup(conn, team_id=4476):
    conn.execute("DELETE FROM news"); conn.execute("DELETE FROM player_clearances")
    conn.execute("INSERT OR REPLACE INTO players(id, team_id, name, first_name, last_name) VALUES (?,?,?,?,?)",
                 (PID, team_id, "Dario Brizuela", "Darío", "Brizuela"))
    conn.execute("INSERT INTO news(link,title,published_at,source,category,recovery,player_id,created_at)"
                 " VALUES ('https://x.test/injury','Brizuela, lesionado','%s','AS','injury',0,?,?)" % INJURY_AT, (PID, INJURY_AT))


def _state(ctx):
    with session(ctx.db_path) as conn:
        return injury_status(conn, [PID], "en", 30)[PID]["state"]


class Fake:
    """Answers by URL part, like the real services would."""
    def __init__(self, routes):
        self.routes, self.asked = routes, []

    async def get(self, url, ttl=0, lane=None):
        self.asked.append(url)
        for key, body in self.routes.items():
            if key in url:
                if isinstance(body, Exception):
                    raise body
                return body
        raise RuntimeError(f"no answer for {url}")


def _games(clubs=("Real Madrid", "Virtus Bologna"), when="2026-12-16T19:00:00"):
    return json.dumps({"data": [{"gameCode": 55, "played": True, "utcDate": when, "local": {"club": {"name": clubs[0]}}, "road": {"club": {"name": clubs[1]}}}]})


def _stats(name="BRIZUELA, DARIO", seconds=1163.0):
    player = lambda n, t: {"player": {"person": {"name": n}}, "stats": {"timePlayed": t}}  # noqa: E731
    return json.dumps({"local": {"players": [player("OTHER, MAN", 600.0), player(name, seconds)]}, "road": {"players": []}})


def test_names_from_the_statistics_service_match_the_acb_player():
    assert recovery.same_person("Darío", "Brizuela", "BRIZUELA, DARIO")
    assert recovery.same_person("Dario", "Brizuela", "BRIZUELA ARRIETA, DARIO")   # compound surname
    assert not recovery.same_person("Darío", "Brizuela", "GARCIA, DARIO")
    assert not recovery.same_person("Pablo", "Brizuela", "BRIZUELA, DARIO")        # same surname, other man


def test_the_sweep_runs_when_the_day_changes_in_madrid():
    assert recovery.seconds_until(0, datetime(2026, 12, 17, 22, 30, tzinfo=timezone.utc)) == 1800   # 23:30 in Madrid
    assert recovery.seconds_until(0, datetime(2026, 12, 17, 23, 0, 1, tzinfo=timezone.utc)) > 23 * 3600  # just after 00:00


def test_the_daily_sweep_waits_for_five_in_the_morning_in_madrid():
    assert recovery.seconds_until(5, datetime(2026, 12, 17, 3, 0, tzinfo=timezone.utc)) == 3600     # winter: 04:00 there
    assert recovery.seconds_until(5, datetime(2026, 12, 17, 4, 0, tzinfo=timezone.utc)) == 86400    # exactly 05:00: tomorrow's
    assert recovery.seconds_until(5, datetime(2027, 7, 1, 2, 0, tzinfo=timezone.utc)) == 3600       # summer: 04:00 there
    assert recovery.seconds_until(5, datetime(2027, 3, 28, 0, 0, tzinfo=timezone.utc)) == 3 * 3600  # clocks jump 02:00 -> 03:00


def test_an_acb_game_with_minutes_after_the_injury_clears_him(seeded):
    with session(seeded.db_path) as conn:
        _setup(conn)
        conn.execute("UPDATE matches SET start_utc='2026-12-12T18:00:00Z' WHERE id=105375")
        conn.execute("INSERT OR REPLACE INTO player_games(match_id, player_id, team_id, minutes) VALUES (105375, ?, 4476, '12:30')", (PID,))
    assert _state(seeded) == "injured"
    seeded.fetcher = Fake({})
    assert asyncio.run(recovery.sweep_recoveries(seeded)) == 1
    assert _state(seeded) == "healthy" and seeded.fetcher.asked == []          # found in our own data: nothing fetched


def test_a_dnp_row_does_not_clear_him(seeded):
    with session(seeded.db_path) as conn:
        _setup(conn)
        conn.execute("INSERT OR REPLACE INTO player_games(match_id, player_id, team_id, minutes) VALUES (105375, ?, 4476, '00:00')", (PID,))
        conn.execute("UPDATE matches SET start_utc='2026-12-12T18:00:00Z' WHERE id=105375")
    seeded.fetcher = Fake({"competitions/E/": json.dumps({"data": []}), "competitions/U/": json.dumps({"data": []}), "news.google.com": "<rss><channel></channel></rss>"})
    assert asyncio.run(recovery.sweep_recoveries(seeded)) == 0 and _state(seeded) == "injured"


def test_playing_in_the_euroleague_clears_him(seeded):
    with session(seeded.db_path) as conn:
        _setup(conn)
    seeded.fetcher = Fake({"/games/55/stats": _stats(), "competitions/E/seasons/E2026/games": _games(), "competitions/U/": json.dumps({"data": []})})
    assert asyncio.run(recovery.sweep_recoveries(seeded)) == 1
    assert _state(seeded) == "healthy"
    with session(seeded.db_path) as conn:
        r = conn.execute("SELECT source, evidence_at, detail FROM player_clearances").fetchone()
    assert (r["source"], r["evidence_at"]) == ("euroleague", "2026-12-16T19:00:00Z") and "19 min" in r["detail"]


def test_a_game_before_the_injury_or_without_minutes_proves_nothing(seeded):
    with session(seeded.db_path) as conn:
        _setup(conn)
    quiet = {"competitions/U/": json.dumps({"data": []}), "news.google.com": "<rss><channel></channel></rss>"}
    seeded.fetcher = Fake({**quiet, "competitions/E/seasons/E2026/games": _games(when="2026-12-01T19:00:00")})   # before the injury
    assert asyncio.run(recovery.sweep_recoveries(seeded)) == 0
    seeded.fetcher = Fake({**quiet, "/games/55/stats": _stats(seconds=0.0), "competitions/E/seasons/E2026/games": _games()})  # on the bench
    assert asyncio.run(recovery.sweep_recoveries(seeded)) == 0 and _state(seeded) == "injured"


def test_a_headline_saying_he_is_back_clears_him_and_a_plain_mention_does_not(seeded):
    with session(seeded.db_path) as conn:
        _setup(conn)
    rss = lambda title: ("<rss><channel><item><title>%s</title><link>https://n.test/a</link>"  # noqa: E731
                         "<pubDate>Wed, 16 Dec 2026 11:00:00 GMT</pubDate></item></channel></rss>" % title)
    base = {"competitions/E/": json.dumps({"data": []}), "competitions/U/": json.dumps({"data": []})}
    seeded.fetcher = Fake({**base, "news.google.com": rss("Brizuela anota 12 puntos y lidera al equipo")})
    assert asyncio.run(recovery.sweep_recoveries(seeded)) == 0
    seeded.fetcher = Fake({**base, "news.google.com": rss("Brizuela vuelve tras su lesión de rodilla")})
    assert asyncio.run(recovery.sweep_recoveries(seeded)) == 1 and _state(seeded) == "healthy"


def test_a_new_injury_after_the_evidence_marks_him_again(seeded):
    with session(seeded.db_path) as conn:
        _setup(conn)
        conn.execute("INSERT INTO player_clearances VALUES (?, '2026-12-16T19:00:00Z', 'euroleague', 'played', NULL, '2026-12-17T00:00:00Z')", (PID,))
        conn.execute("INSERT INTO news(link,title,published_at,source,category,recovery,player_id,created_at)"
                     " VALUES ('https://x.test/again','Brizuela, otra lesión','2026-12-17T09:00:00Z','AS','injury',0,?,?)", (PID, INJURY_AT))
    assert _state(seeded) == "injured"
