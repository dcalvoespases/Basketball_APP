import asyncio
import json

from app import events, sync
from app.db import session

NAMES = {4475: "Surne Bilbao", 4471: "Kids&Us Manresa"}


def header(**kw):
    h = {"match_id": 1, "status": "IN_PROGRESS", "quarter": 1, "time_left": "05:00", "home_score": 10,
         "away_score": 8, "home_team_id": 4475, "away_team_id": 4471,
         "quarter_scores": [{"quarter": 1, "home": 10, "away": 8}]}
    h.update(kw)
    return h


PLAYERS = [
    {"player_id": 1, "team_id": 4475, "name": "A", "points": 12, "valuation": 5},
    {"player_id": 2, "team_id": 4475, "name": "B", "points": 9, "valuation": 9},
    {"player_id": 3, "team_id": 4471, "name": "C", "points": 7, "valuation": 1},
]


def types(evs):
    return [e["key"] for e in evs]


def test_not_started_has_no_events():
    assert events.compute_match_events(header(status="NOT_STARTED"), [], NAMES) == []


def test_live_quarter_in_progress_only_has_match_start():
    assert types(events.compute_match_events(header(), PLAYERS, NAMES)) == ["match_start:1"]


def test_quarter_end_detected_by_clock_or_by_next_quarter():
    by_clock = events.compute_match_events(header(time_left="00:00"), PLAYERS, NAMES)
    assert "quarter_end:1:1" in types(by_clock)
    q = by_clock[-1]
    assert (q["data"]["home_score"], q["data"]["away_score"]) == (10, 8)
    next_q = events.compute_match_events(
        header(quarter=2, quarter_scores=[{"quarter": 1, "home": 10, "away": 8}, {"quarter": 2, "home": 5, "away": 9}],
               time_left="07:10"), PLAYERS, NAMES)
    assert types(next_q) == ["match_start:1", "quarter_end:1:1"]


def test_halftime_and_final_top_scorers_and_cumulative_score():
    qs = [{"quarter": i + 1, "home": 20, "away": 20} for i in range(4)]
    evs = events.compute_match_events(
        header(status="FINALIZED", quarter=4, time_left="00:00", home_score=80, away_score=80, quarter_scores=qs),
        PLAYERS, NAMES)
    keys = types(evs)
    assert "quarter_end:1:2" in keys and "top_player:1:4475:half" in keys
    assert "quarter_end:1:4" not in keys and "match_end:1" in keys  # last quarter is covered by match_end
    final = [e for e in evs if e["key"] == "top_player:1:4475:final"][0]
    assert final["data"]["player"] == "A" and final["data"]["points"] == 12
    assert [e for e in evs if e["key"] == "quarter_end:1:2"][0]["data"]["home_score"] == 40


def test_events_are_idempotent(ctx):
    evs = events.compute_match_events(header(status="FINALIZED", quarter=4, home_score=3, away_score=2,
                                            quarter_scores=[{"quarter": 4, "home": 3, "away": 2}]), PLAYERS, NAMES)
    with session(ctx.db_path) as conn:
        first = events.store_match_events(conn, 1, evs)
        second = events.store_match_events(conn, 1, evs)
        total = conn.execute("SELECT COUNT(*) FROM events").fetchone()[0]
    assert first == len(evs) and second == 0 and total == len(evs)


def test_first_sight_is_silent_for_finished_matches_and_for_old_quarters_of_live_ones(ctx):
    fin = events.compute_match_events(header(status="FINALIZED", quarter=1, home_score=3, away_score=2), PLAYERS, NAMES)
    live = events.compute_match_events(
        header(match_id=2, quarter=3, quarter_scores=[{"quarter": 1, "home": 1, "away": 1},
                                                      {"quarter": 2, "home": 1, "away": 1}]), PLAYERS, NAMES)
    with session(ctx.db_path) as conn:
        events.store_match_events(conn, 1, fin)
        events.store_match_events(conn, 2, live)
        done = conn.execute("SELECT notified FROM events WHERE match_id=1").fetchall()
        part = conn.execute("SELECT key, notified FROM events WHERE match_id=2 ORDER BY id").fetchall()
    assert all(r["notified"] == 1 for r in done)
    assert [r["notified"] for r in part][:-1] == [1] * (len(part) - 1) and part[-1]["notified"] == 0


def test_render_event_is_localized():
    row = {"type": "match_end", "data_json": '{"home":"A","away":"B","home_score":80,"away_score":70}'}
    assert events.render_event(row, "en")["title"] == "Final score"
    assert events.render_event(row, "es")["title"] == "Final del partido"
    assert events.render_event(row, "ca")["body"] == "A 80 - 70 B"
    assert events.render_event(row, "xx")["title"] == "Final score"  # unknown language -> English


def test_news_events_only_for_new_injury_and_transfer_items(seeded):
    with session(seeded.db_path) as conn:
        rows = conn.execute("SELECT type, team_id, data_json, notified FROM events WHERE key LIKE 'news:%'").fetchall()
        kinds = sorted(r["type"] for r in rows)
        before = conn.execute("SELECT COUNT(*) FROM events").fetchone()[0]
    assert kinds == ["injury", "trade", "trade"]
    assert all(r["notified"] == 1 for r in rows)  # 2026-12-09 items are old relative to "now": silent
    asyncio.run(sync.sync_news(seeded))  # same feeds again: nothing new
    with session(seeded.db_path) as conn:
        assert conn.execute("SELECT COUNT(*) FROM events").fetchone()[0] == before


def test_match_first_seen_finished_is_dated_at_match_time_without_half_time_repeat(ctx):
    evs = events.compute_match_events(header(status="FINALIZED", quarter=4, home_score=3, away_score=2,
                                            quarter_scores=[{"quarter": q, "home": 1, "away": 1} for q in (1, 2, 3, 4)]),
                                      PLAYERS, NAMES)
    assert any(e["key"].endswith(":half") for e in evs)
    with session(ctx.db_path) as conn:
        events.store_match_events(conn, 1, evs, "2026-10-04T16:00:00Z")
        rows = {r["key"]: r["created_at"] for r in conn.execute("SELECT key, created_at FROM events")}
    assert not any(k.endswith(":half") for k in rows)
    assert rows["match_start:1"] == "2026-10-04T16:00:00Z"
    assert rows["quarter_end:1:2"] == "2026-10-04T17:00:00Z"
    assert rows["match_end:1"] == "2026-10-04T18:00:00Z"


def _league_db(conn, statuses):
    """Two rounds of two games; statuses for (r1g1, r1g2, r2g1, r2g2); standings with A leading."""
    conn.execute("DELETE FROM matches")
    conn.execute("DELETE FROM standings")
    for tid, name in ((1, "A"), (2, "B"), (3, "Valencia Basket"), (4, "D")):
        conn.execute("INSERT OR REPLACE INTO teams(id, name, short_name) VALUES (?,?,?)", (tid, name, name))
    games = [(11, 1, "2026-10-03T16:00:00Z"), (12, 1, "2026-10-04T16:00:00Z"),
             (21, 2, "2026-10-10T16:00:00Z"), (22, 2, "2026-10-11T16:00:00Z")]
    for (mid, rnd, start), st in zip(games, statuses):
        conn.execute("INSERT INTO matches(id, round, home_id, away_id, start_utc, status) VALUES (?,?,1,2,?,?)",
                     (mid, rnd, start, st))
    set_table(conn, [1, 2, 3, 4])


def set_table(conn, order):
    conn.execute("DELETE FROM standings")
    for pos, tid in enumerate(order, 1):
        conn.execute("INSERT INTO standings(team_id, position, played, wins, losses) VALUES (?,?,2,?,?)",
                     (tid, pos, 2 - min(pos - 1, 2), min(pos - 1, 2)))


def test_round_summary_new_leader_and_copa_after_the_cut(ctx, monkeypatch):
    from datetime import datetime, timezone
    now = datetime(2026, 10, 11, 20, 0, tzinfo=timezone.utc)
    monkeypatch.setitem(events.COPA, "cut_round", 2)
    monkeypatch.setitem(events.COPA, "places", 2)
    with session(ctx.db_path) as conn:
        _league_db(conn, ["FINALIZED", "FINALIZED", "FINALIZED", "SCHEDULED"])
        assert events.league_round_events(conn, now) == []          # first run: only records round 1
        assert events.league_round_events(conn, now) == []          # round 2 not finished yet
        conn.execute("UPDATE matches SET status='FINALIZED' WHERE id=22")
        set_table(conn, [2, 1, 3, 4])                               # B overtakes A
        assert events.league_round_events(conn, now) == ["new_leader", "copa_set"]
        assert events.league_round_events(conn, now) == []          # once only
        rows = {r["key"]: r for r in conn.execute("SELECT * FROM events")}
    assert json.loads(rows["round:2"]["data_json"])["leader"] == "B" and rows["round:2"]["notified"] == 0
    assert json.loads(rows["copa:2"]["data_json"])["teams"] == "Valencia Basket, B"   # host + best other


def test_rounds_that_ended_long_ago_are_recorded_silently_and_postponed_games_ignored(ctx):
    from datetime import datetime, timezone
    with session(ctx.db_path) as conn:
        _league_db(conn, ["FINALIZED", "FINALIZED", "FINALIZED", "SCHEDULED"])
        conn.execute("UPDATE matches SET start_utc='2026-11-30T16:00:00Z' WHERE id=22")  # moved weeks later
        events.league_round_events(conn, datetime(2026, 10, 11, 20, tzinfo=timezone.utc))  # records round 2 at once
        assert events.completed_rounds(conn).keys() == {1, 2}
        conn.execute("DELETE FROM meta WHERE key LIKE 'league.%'")
        conn.execute("INSERT INTO meta VALUES ('league.last_round', '1')")
        events.league_round_events(conn, datetime(2026, 10, 20, tzinfo=timezone.utc))      # 9 days later
        row = conn.execute("SELECT notified, created_at FROM events WHERE key='round:2'").fetchone()
    assert row["notified"] == 1 and row["created_at"] == "2026-10-10T18:00:00Z"
