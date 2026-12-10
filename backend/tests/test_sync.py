import asyncio

from app import sync
from app.db import session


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
