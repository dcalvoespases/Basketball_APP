import asyncio

from app import sync
from app.db import session
from tests.conftest import fixture_text


def test_sync_fills_tables_and_backfill_is_resumable(seeded):
    with session(seeded.db_path) as conn:
        assert conn.execute("SELECT COUNT(*) FROM standings").fetchone()[0] == 3
        assert conn.execute("SELECT COUNT(*) FROM matches").fetchone()[0] == 3
        m = conn.execute("SELECT details_synced, home_score FROM matches WHERE id=105375").fetchone()
        assert (m["details_synced"], m["home_score"]) == (1, 107)
        assert conn.execute("SELECT COUNT(*) FROM shots WHERE match_id=105375").fetchone()[0] == 26
        assert conn.execute("SELECT COUNT(*) FROM player_games WHERE match_id=105375").fetchone()[0] == 4
        assert conn.execute("SELECT slug FROM teams WHERE id=4476").fetchone()[0] == "real-madrid"
    # the second finalized match (105376) has no details yet: backfill tries it once; the fixture server
    # answers with match 105375's page, so the id mismatch is rejected and nothing is stored
    seeded.fetcher.requested.clear()
    assert asyncio.run(sync.backfill_matches(seeded)) == 0
    assert len(seeded.fetcher.requested) == 1
    assert asyncio.run(sync.backfill_matches(seeded)) == 0
    assert len(seeded.fetcher.requested) == 1  # back-off: it is not retried right away
    with session(seeded.db_path) as conn:
        assert conn.execute("SELECT details_synced FROM matches WHERE id=105376").fetchone()[0] == 0


def test_schema_change_keeps_last_good_data(seeded, monkeypatch, caplog):
    class Broken(type(seeded.fetcher)):
        async def get(self, url, ttl=0):
            return "<html><body>redesigned, no RSC here</body></html>"

    seeded.fetcher.__class__ = Broken
    with session(seeded.db_path) as conn:
        before = [tuple(r) for r in conn.execute("SELECT * FROM standings ORDER BY team_id")]
    with caplog.at_level("WARNING"):
        ok = asyncio.run(sync.run_job(seeded, "standings", sync.sync_standings))
    assert ok is False
    assert "SCHEMA CHANGE" in caplog.text
    with session(seeded.db_path) as conn:
        assert [tuple(r) for r in conn.execute("SELECT * FROM standings ORDER BY team_id")] == before
        err = conn.execute("SELECT value FROM meta WHERE key='job.standings.error'").fetchone()[0]
    assert "standings list not found" in err


def test_news_are_deduped_by_link_filtered_and_classified(seeded):
    with session(seeded.db_path) as conn:
        rows = {r["link"]: r for r in conn.execute("SELECT * FROM news")}
        teams = {r["link"]: [t["team_id"] for t in conn.execute(
            "SELECT team_id FROM news_teams WHERE news_id=?", (r["id"],))] for r in rows.values()}
    assert "https://example.test/nba/news-4" not in rows            # unrelated NBA item filtered out
    assert len(rows) == 5                                           # news-1 only once (dedupe by link)
    inj = rows["https://example.test/acb/news-1"]
    assert inj["category"] == "injury" and inj["source"] == "AS" and inj["image"].endswith("1.jpg")
    assert inj["player_id"] == 30005547 and teams[inj["link"]] == [4476]   # player + team attached
    assert rows["https://example.test/acb/news-2"]["category"] == "transfer"
    assert rows["https://example.test/acb/news-5"]["category"] == "transfer"
    assert rows["https://example.test/acb/news-3"]["category"] == "general"


def test_poll_live_only_touches_matches_in_window(seeded):
    seeded.fetcher.requested.clear()
    assert asyncio.run(sync.poll_live(seeded)) == 0   # fixture matches are months away / finished
    assert seeded.fetcher.requested == []


def test_poll_live_picks_started_unfinished_match_and_finalizes_it(seeded):
    from datetime import datetime, timedelta, timezone
    start = (datetime.now(timezone.utc) - timedelta(hours=1)).strftime("%Y-%m-%dT%H:%M:%SZ")
    with session(seeded.db_path) as conn:
        conn.execute("DELETE FROM events WHERE match_id=105375")
        conn.execute("UPDATE matches SET status='IN_PROGRESS', start_utc=?, details_synced=0, home_score=0,"
                     " away_score=0 WHERE id=105375", (start,))
    seeded.fetcher.requested.clear()
    assert asyncio.run(sync.poll_live(seeded)) == 1
    assert len(seeded.fetcher.requested) == 2  # the game and, now that it has ended, its final box score
    with session(seeded.db_path) as conn:
        m = conn.execute("SELECT status, home_score, details_synced FROM matches WHERE id=105375").fetchone()
        keys = {r["key"] for r in conn.execute("SELECT key FROM events WHERE match_id=105375")}
    assert (m["status"], m["home_score"], m["details_synced"]) == ("FINALIZED", 107, 1)
    assert {"match_start:105375", "match_end:105375", "quarter_end:105375:2"} <= keys
    assert seeded.league_dirty.is_set()  # standings refresh requested after a match ends
    assert asyncio.run(sync.poll_live(seeded)) == 0  # finalized: no longer polled


def test_teams_loop_survives_an_unexpected_error(monkeypatch, settings):
    import asyncio
    from app import scheduler

    calls = []

    async def boom(ctx):
        calls.append(1)
        raise RuntimeError("database is locked")

    monkeypatch.setattr(scheduler, "_teams_and_players_once", boom)

    class S:
        teams_seconds = 0.01

    class C:
        settings = S()

    async def run():
        task = asyncio.create_task(scheduler.teams_and_players_loop(C()))
        await asyncio.sleep(0.1)
        alive = not task.done()
        task.cancel()
        await asyncio.gather(task, return_exceptions=True)
        return alive

    assert asyncio.run(run()) and len(calls) >= 2


def test_player_page_fills_position_missing_from_roster(seeded):
    with session(seeded.db_path) as conn:
        conn.execute("UPDATE players SET position_raw=NULL WHERE id=20201774")
    asyncio.run(sync.sync_player(seeded, 20201774))
    with session(seeded.db_path) as conn:
        assert conn.execute("SELECT position_raw FROM players WHERE id=20201774").fetchone()[0] == "Escolta"


def test_players_who_left_a_roster_still_get_their_page_synced(seeded):
    with session(seeded.db_path) as conn:
        pid = conn.execute("SELECT player_id FROM player_games LIMIT 1").fetchone()[0]
        conn.execute("UPDATE players SET team_id=NULL, stats_synced_at=NULL WHERE id=?", (pid,))
    seeded.fetcher.requested.clear()
    asyncio.run(sync.sync_players(seeded))
    assert any(f"player-{pid}?" in u for u in seeded.fetcher.requested)


def test_news_make_team_updates_and_coach_changes(seeded):
    from datetime import datetime, timezone
    now = datetime(2026, 12, 11, 12, tzinfo=timezone.utc)
    item = lambda n, title: {"title": title, "text": title, "link": f"https://example.test/x/{n}",  # noqa: E731
                             "source": "AS", "image": None, "published_at": "2026-12-11T11:00:00Z"}
    with session(seeded.db_path) as conn:
        conn.execute("DELETE FROM events")
        sync.ingest_news(conn, [item(1, "El Real Madrid presenta su nueva equipación"),
                                item(2, "El Real Madrid destituye a su entrenador tras la derrota"),
                                item(3, "La NBA cambia el formato del All-Star")], now)
        evs = {r["type"]: r for r in conn.execute("SELECT type, team_id, notified, data_json FROM events")}
    assert set(evs) == {"team_news", "coach"}
    assert evs["team_news"]["team_id"] == 4476 and evs["team_news"]["notified"] == 0
    assert '"team": "Real Madrid"' in evs["coach"]["data_json"]


def test_team_roster_comes_from_the_full_squad_page(seeded):
    with session(seeded.db_path) as conn:
        ids = {r[0] for r in conn.execute("SELECT id FROM players WHERE team_id=4476")}
    assert 39990001 in ids and 39990002 not in ids and len(ids) == 4


def test_departure_news_takes_the_player_off_the_roster_before_acb_does(seeded):
    from datetime import datetime, timedelta, timezone
    now = datetime.now(timezone.utc)
    published = (now - timedelta(minutes=35)).strftime("%Y-%m-%dT%H:%M:%SZ")
    started = (now - timedelta(seconds=1)).strftime("%Y-%m-%dT%H:%M:%SZ")
    title = "Alex Sample y el Real Madrid separan sus caminos"
    with session(seeded.db_path) as conn:
        conn.execute("UPDATE teams SET roster_synced_at='2026-01-01T00:00:00Z' WHERE id=4476")
        sync.ingest_news(conn, [{"title": title, "text": title, "link": "https://example.test/x/left", "source": "AS",
                                 "image": None, "published_at": published}], now)
        assert sync.apply_departures(conn, now) == {4476}
        assert sync.apply_departures(conn, now) == set()  # already applied
        teams, players = sync.news_followups(conn, started, now)
    assert teams == {4476} and players == {39990001}
    asyncio.run(sync.sync_team(seeded, 4476))  # the acb.com squad page still lists him
    with session(seeded.db_path) as conn:
        p = conn.execute("SELECT team_id, left_team_id FROM players WHERE id=39990001").fetchone()
        assert (p["team_id"], p["left_team_id"]) == (None, 4476)
        assert conn.execute("SELECT COUNT(*) FROM players WHERE team_id=4476").fetchone()[0] == 3


def test_recent_news_are_reclassified_with_new_keywords(seeded):
    from datetime import datetime, timezone
    now = datetime(2026, 12, 12, 15, tzinfo=timezone.utc)
    with session(seeded.db_path) as conn:
        conn.execute("INSERT INTO news(link,title,published_at,source,category,recovery,created_at) VALUES"
                     " ('https://example.test/x/old','Mac McClung y FIATC Girona separan sus caminos',"
                     " '2026-12-12T14:14:19Z','ACB','general',0,'2026-12-12T14:29:01Z')")
        assert sync.reclassify_recent(conn, now) == 1
        assert conn.execute("SELECT category FROM news WHERE link='https://example.test/x/old'").fetchone()[0] == "transfer"


def test_live_changes_bump_the_feed_and_wake_waiters(seeded):
    from datetime import datetime, timedelta, timezone
    start = (datetime.now(timezone.utc) - timedelta(hours=1)).strftime("%Y-%m-%dT%H:%M:%SZ")
    with session(seeded.db_path) as conn:
        conn.execute("UPDATE matches SET status='IN_PROGRESS', start_utc=?, home_score=0, away_score=0"
                     " WHERE id=105375", (start,))

    async def go():
        seeded.live.active = True
        v = seeded.live.version
        waiter = asyncio.create_task(seeded.live.wait(v, 5))
        await asyncio.sleep(0)
        assert await sync.poll_live(seeded) == 1
        await asyncio.wait_for(waiter, 1)  # woken by the change, long before the 5 s timeout
        return v

    v = asyncio.run(go())
    assert seeded.live.version > v and seeded.push_dirty.is_set()
    asyncio.run(sync.poll_live(seeded))
    assert seeded.live.active is False  # the game is final now: the next poll finds nothing live


def test_live_score_is_announced_before_the_box_score_is_read(seeded, monkeypatch):
    parsed = sync.parsers.parse_match_page(fixture_text("match.html"))
    parsed["header"].update(status="IN_PROGRESS", home_score=50)  # a game under way whose score has just changed
    monkeypatch.setattr(sync.parsers, "parse_match_page", lambda html: parsed)
    seeded.box_at.clear()  # the box score is due
    before, at_box = seeded.live.version, []

    async def box(ctx, match_id, header, lane=None):
        at_box.append(ctx.live.version)

    monkeypatch.setattr(sync, "sync_boxscore", box)
    asyncio.run(sync.sync_match(seeded, 105375, "live"))
    assert at_box == [before + 1]                  # waiting apps were already told
    assert seeded.live.version == before + 2       # and told again once the box score was in


def test_live_polls_start_at_a_steady_pace(seeded):
    from app.scheduler import live_pause
    s = seeded.settings
    seeded.live.active = True
    assert live_pause(seeded, 1.0) == s.live_seconds - 1.0
    assert live_pause(seeded, 60.0) == 0.5         # a slow round never makes the next ones pile up
    seeded.live.active = False
    assert live_pause(seeded, 1.0) == s.live_idle_seconds - 1.0


def test_fetcher_live_lane_does_not_wait_behind_the_background_queue():
    import time as _t
    from app.fetcher import Fetcher

    class Client:
        async def get(self, url):
            class R:
                text = "ok"

                def raise_for_status(self):
                    pass
            return R()

    f = Fetcher("t", min_interval=1.0, client=Client(), lanes={"live": 0.0})

    async def go():
        await f.get("https://www.acb.com/a")
        t0 = _t.monotonic()
        await f.get("https://live.acb.com/b", lane="live")  # the background gap does not apply
        fast = _t.monotonic() - t0
        t0 = _t.monotonic()
        await f.get("https://www.acb.com/c")  # same site as the first request, no lane: waits its turn
        return fast, _t.monotonic() - t0

    fast, slow = asyncio.run(go())
    assert fast < 0.2 and slow > 0.5


def test_team_sync_fills_every_players_stats_from_one_page(ctx):
    asyncio.run(sync.sync_teams_list(ctx))
    asyncio.run(sync.sync_team(ctx, 4476))
    with session(ctx.db_path) as conn:
        rows = {r["id"]: r for r in conn.execute("SELECT id, stats_json, stats_synced_at FROM players WHERE team_id=4476")}
    import json
    assert json.loads(rows[39990001]["stats_json"])["averages"]["points"] == 12.4
    assert json.loads(rows[30005547]["stats_json"])["averages"]["plusMinus"] == -1.0
    assert rows[39990001]["stats_synced_at"] is None  # the player page (bio) is still read later
    assert any("/estadisticas" in u for u in ctx.fetcher.requested)


def test_team_stats_parser_keys_players_by_id():
    from app import parsers
    from tests.conftest import fixture_text
    out = parsers.parse_team_stats_page(fixture_text("team_stats.html"))
    assert set(out) == {39990001, 30005547} and out[39990001]["averages"]["numGames"] == 7


def test_a_story_naming_two_clubs_does_not_take_a_player_off_his_new_club(seeded):
    from datetime import datetime, timedelta, timezone
    now = datetime.now(timezone.utc)
    published = (now - timedelta(minutes=10)).strftime("%Y-%m-%dT%H:%M:%SZ")
    title = "Alex Sample rescinde con Real Madrid y Kids&Us Manresa"  # two clubs: could be an arrival
    with session(seeded.db_path) as conn:
        conn.execute("INSERT INTO news(link,title,published_at,source,category,player_id,created_at)"
                     " VALUES ('https://example.test/x/two',?,?,'AS','transfer',39990001,?)", (title, published, published))
        nid = conn.execute("SELECT id FROM news WHERE link='https://example.test/x/two'").fetchone()[0]
        conn.executemany("INSERT INTO news_teams(news_id, team_id) VALUES (?,?)", [(nid, 4476), (nid, 4471)])
        assert sync.apply_departures(conn, now) == set()
        assert conn.execute("SELECT team_id FROM players WHERE id=39990001").fetchone()[0] == 4476


def test_the_daily_sweep_reads_the_news_first_then_every_team_and_player_again(seeded):
    with session(seeded.db_path) as conn:  # read an hour ago: far too recent for the ordinary 12-hour pass
        conn.execute("UPDATE players SET stats_synced_at=strftime('%Y-%m-%dT%H:%M:%SZ','now','-1 hour')")
    seeded.fetcher.requested.clear()
    asyncio.run(sync.daily_sweep(seeded))
    asked = seeded.fetcher.requested
    news, team, player = (next(i for i, u in enumerate(asked) if k in u) for k in ("feeds.as.com", "/equipos/real-madrid-9?", "/jugadores/"))
    assert news < team
    with session(seeded.db_path) as conn:
        teams = conn.execute("SELECT COUNT(*) FROM teams").fetchone()[0]
        players = {r[0] for r in conn.execute("SELECT id FROM players WHERE team_id IS NOT NULL")}
    assert sum(1 for u in asked if "/equipos/" in u and "/plantilla" not in u and "/estadisticas" not in u) >= teams
    assert all(any(f"player-{p}?" in u for u in asked) for p in players)  # also the ones read minutes ago
    assert player > news


def test_a_game_that_ends_gets_its_final_box_score(seeded, monkeypatch):
    """The box score stored while the game was live lacks its last seconds: it is read once more at the end."""
    def box():
        with session(seeded.db_path) as conn:
            return tuple(conn.execute("SELECT boxscore_json, details_synced FROM matches WHERE id=105375").fetchone())

    final, _ = box()
    live = "UPDATE matches SET status='IN_PROGRESS', details_synced=0, boxscore_json='{}' WHERE id=105375"
    with session(seeded.db_path) as conn:
        conn.execute(live)
    asyncio.run(sync.sync_match(seeded, 105375, "live"))
    assert box() == (final, 1)
    seeded.fetcher.requested.clear()
    asyncio.run(sync.sync_match(seeded, 105375))
    assert not any("/estadisticas" in u for u in seeded.fetcher.requested)  # once is enough

    with session(seeded.db_path) as conn:  # the page fails at that moment: the live one stays and the backfill tries again
        conn.execute(live)
    with monkeypatch.context() as m:
        m.setattr(sync.parsers, "parse_statistics_page", lambda html: {})
        asyncio.run(sync.sync_match(seeded, 105375, "live"))
    assert box() == ("{}", 0)
    assert asyncio.run(sync.backfill_matches(seeded)) == 1
    assert box() == (final, 1)


def test_a_calendar_page_behind_the_live_one_does_not_reopen_a_finished_game(seeded):
    m = next(m for m in sync.parsers.parse_calendar(fixture_text("calendar.html")) if m["id"] == 105375)
    with session(seeded.db_path) as conn:
        score = lambda: tuple(conn.execute("SELECT status, home_score FROM matches WHERE id=105375").fetchone())  # noqa: E731
        sync.upsert_match(conn, {**m, "status": "IN_PROGRESS", "home_score": 100})
        assert score() == ("FINALIZED", 107)
        sync.upsert_match(conn, {**m, "home_score": 108})  # a corrected final score still counts
        assert score() == ("FINALIZED", 108)
