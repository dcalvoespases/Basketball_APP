import asyncio
import base64
import dataclasses
import json
from datetime import datetime
from urllib.parse import parse_qs, urlparse

import httpx
from fastapi.testclient import TestClient

from app import sync
from app.api import estimate
from app.db import session
from app.main import create_app

DEVICE = {"X-Device-Id": "test-device-0123456789"}


def _scheduled(conn, home=4475, away=4471, start="2099-01-10T18:00:00Z", mid=999001) -> int:
    """A future game; by default between the two teams of the finished fixture match (a meeting to show)."""
    conn.execute("INSERT INTO matches(id,round,home_id,away_id,start_utc,status) VALUES(?,30,?,?,?,'NOT_STARTED')",
                 (mid, home, away, start))
    return mid


def test_finished_boxscore_lines_carry_every_stat(client):
    b = client.get("/api/v1/matches/105375").json()["boxscore"]
    p = b["home"]["bench"][0]
    for k in ("minutes", "points", "rebounds", "assists", "steals", "blocks", "turnovers", "fouls",
              "plus_minus", "rating", "fg2", "fg3", "ft", "started"):
        assert k in p, k


def test_backfill_fetches_box_scores_missing_from_older_finished_games(seeded):
    with session(seeded.db_path) as conn:
        conn.execute("UPDATE matches SET boxscore_json=NULL WHERE id=105375")
    asyncio.run(sync.backfill_matches(seeded))
    with session(seeded.db_path) as conn:
        assert conn.execute("SELECT boxscore_json FROM matches WHERE id=105375").fetchone()[0]


def test_estimate_favours_the_better_team_and_is_even_for_equal_ones():
    good = {"played": 10, "points_for": 900, "points_against": 800}
    bad = {"played": 10, "points_for": 800, "points_against": 900}
    e = estimate(good, bad, 3.0)
    assert e["home"] > e["away"] and e["home_win_pct"] > 75 and e["home_win_pct"] + e["away_win_pct"] == 100
    even = estimate(good, good, 0.0)
    assert even["home"] == even["away"] and even["home_win_pct"] == 50
    assert estimate(None, good, 3.0) is None and estimate({**good, "played": 0}, good, 3.0) is None


def test_preview_has_standings_meetings_form_with_best_player_and_estimate(client, seeded):
    with session(seeded.db_path) as conn:
        mid = _scheduled(conn)
        ranked = _scheduled(conn, home=4476, away=4478, mid=999002)  # the standings fixture has these teams
    r = client.get(f"/api/v1/matches/{ranked}/preview").json()
    assert r["standings"]["home"]["team"]["id"] == 4476 and r["standings"]["away"]["team"]["id"] == 4478
    e = r["estimate"]
    assert 50 < e["home"] < 130 and 50 < e["away"] < 130 and e["home_win_pct"] + e["away_win_pct"] == 100
    p = client.get(f"/api/v1/matches/{mid}/preview").json()
    assert p["match"]["time"] and p["match"]["state"] == "scheduled" and r["venue"]  # Real Madrid synced: stadium
    assert p["standings"]["home"] is None and p["estimate"] is None  # teams missing from the table: no guess
    assert [m["id"] for m in p["head_to_head"]] == [105375]
    last = p["form"]["home"][0]
    assert len(p["form"]["home"]) <= 5 and last["result"] in ("W", "L")
    assert p["form"]["home"][[f["match_id"] for f in p["form"]["home"]].index(105375)]["best"]["name"]
    best = p["form"]["home"][[f["match_id"] for f in p["form"]["home"]].index(105375)]["best"]
    assert {"rebounds", "assists", "last_name", "number"} <= set(best)
