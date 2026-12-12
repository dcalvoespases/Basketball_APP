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


# ------------------------------------------------------------------ Google Calendar against a fake Google

class FakeGoogle:
    def __init__(self):
        self.calls: list[tuple[str, str, dict]] = []

    def __call__(self, req: httpx.Request) -> httpx.Response:
        body = parse_qs(req.content.decode()) if req.headers.get("content-type", "").startswith(
            "application/x-www-form") else (json.loads(req.content) if req.content else {})
        self.calls.append((req.method, req.url.path, body))
        if req.url.path == "/token":
            if body["grant_type"] == ["authorization_code"]:
                claims = base64.urlsafe_b64encode(json.dumps({"email": "fan@example.com"}).encode()).decode().rstrip("=")
                return httpx.Response(200, json={"refresh_token": "r1", "access_token": "a1", "id_token": f"h.{claims}.s",
                                                 "scope": "openid email https://www.googleapis.com/auth/calendar.events"})
            return httpx.Response(200, json={"access_token": "a2"})
        if req.url.path == "/revoke":
            return httpx.Response(200)
        if req.method == "POST":
            return httpx.Response(200, json={"id": "ev1", "htmlLink": "https://calendar.example/ev1"})
        return httpx.Response(200, json={"id": "ev1"})  # PATCH


def _google_app(seeded, google):
    app = create_app(dataclasses.replace(seeded.settings, app_key="k3y", google_client_id="cid",
                                         google_client_secret="csecret", public_url="https://acb.example"))
    app.state.google_transport = httpx.MockTransport(google)
    return app


def test_google_calendar_connect_then_add_an_orange_event_with_one_reminder(seeded):
    google = FakeGoogle()
    h = {**DEVICE, "X-App-Key": "k3y"}
    with session(seeded.db_path) as conn:
        mid = _scheduled(conn)
    with TestClient(_google_app(seeded, google)) as c:
        st = c.get("/api/v1/google/status", headers=h).json()
        assert st == {"available": True, "connected": False, "email": None, "match_ids": []}
        assert c.post("/api/v1/google/events", json={"match_id": mid}, headers=h).status_code == 401

        r = c.post("/api/v1/google/connect", json={"return_url": "https://evil.example/", "lang": "es"}, headers=h)
        q = parse_qs(urlparse(r.json()["url"]).query)
        assert q["redirect_uri"] == ["https://acb.example/api/v1/google/callback"]
        assert "calendar.events" in q["scope"][0] and q["access_type"] == ["offline"]
        state = q["state"][0]
        # Google returns the browser here without the app key; the one-time state is the check
        page = c.get(f"/api/v1/google/callback?code=c0de&state={state}")
        assert page.status_code == 200 and "fan@example.com" in page.text and "Conectado" in page.text
        assert "Conectado" not in c.get(f"/api/v1/google/callback?code=c0de&state={state}").text  # no replay

        assert c.get("/api/v1/google/status", headers=h).json()["email"] == "fan@example.com"
        ev = c.post("/api/v1/google/events", json={"match_id": mid}, headers=h)
        assert ev.status_code == 200 and ev.json()["event_id"] == "ev1"
        method, _, body = google.calls[-1]
        assert method == "POST" and body["colorId"] == "6"
        assert body["reminders"] == {"useDefault": False, "overrides": [{"method": "popup", "minutes": 30}]}
        start, end = (datetime.fromisoformat(body[k]["dateTime"]) for k in ("start", "end"))
        assert (end - start).total_seconds() == 2.5 * 3600 and start.isoformat().startswith("2099-01-10T18:00")
        names = [t["name"] for t in c.get("/api/v1/teams", headers=h).json() if t["id"] in (4475, 4471)]
        assert set(body["summary"].split(" vs ")) == set(names)
        assert body["summary"].startswith(next(t["name"] for t in c.get("/api/v1/teams", headers=h).json() if t["id"] == 4475))

        c.post("/api/v1/google/events", json={"match_id": mid}, headers=h)  # again: updates, no duplicate
        assert google.calls[-1][0] == "PATCH"
        assert c.get("/api/v1/google/status", headers=h).json()["match_ids"] == [mid]
        assert c.post("/api/v1/google/events", json={"match_id": 105375}, headers=h).status_code == 409  # over

        assert c.post("/api/v1/google/disconnect", headers=h).json() == {"ok": True}
        assert google.calls[-1][1] == "/revoke"
        assert c.get("/api/v1/google/status", headers=h).json()["connected"] is False


def test_google_sign_in_returns_only_to_the_app(seeded):
    with TestClient(_google_app(seeded, FakeGoogle())) as c:
        h = {**DEVICE, "X-App-Key": "k3y"}
        url = c.post("/api/v1/google/connect", json={"return_url": "acbbasketball://google"}, headers=h).json()["url"]
        state = parse_qs(urlparse(url).query)["state"][0]
        r = c.get(f"/api/v1/google/callback?code=x&state={state}", follow_redirects=False)
        assert r.status_code == 302 and r.headers["location"] == "acbbasketball://google"
        assert c.get("/api/v1/google/status", headers={"X-App-Key": "k3y"}).status_code == 422  # no device id


def test_google_calendar_not_set_up_on_the_server(client):
    assert client.get("/api/v1/google/status", headers=DEVICE).json()["available"] is False
    assert client.post("/api/v1/google/connect", json={}, headers=DEVICE).status_code == 503
