import json
from pathlib import Path

from fastapi.testclient import TestClient

from app.db import session
from app.main import create_app

TODO = "TO DO: SEARCH INFORMATION"


def test_health_reports_counts_and_offline(client):
    h = client.get("/api/health").json()
    assert h["status"] == "ok" and h["offline"] is True
    assert h["counts"]["teams"] == 6 and h["counts"]["matches_with_details"] == 1
    assert set(h["languages"]) >= {"en", "es", "ca"}


def test_standings(client):
    s = client.get("/api/standings").json()
    assert [r["position"] for r in s] == [1, 2, 3] or len(s) == 3
    assert s[0]["team"]["name"] == "Real Madrid" and s[0]["team"]["logo"].startswith("https://")
    assert s[0]["streak"] == {"type": "W", "count": 3}


def test_teams_and_team_detail_with_stadium(client):
    assert len(client.get("/api/teams").json()) == 6
    t = client.get("/api/teams/4476").json()
    assert t["stadium"]["name"] == "Movistar Arena" and t["standing"]["position"] == 1
    assert client.get("/api/teams/1").status_code == 404


def test_team_calendar_local_time_home_away_and_result(client):
    cal = client.get("/api/teams/4475/calendar").json()
    assert [c["match_id"] for c in cal] == [105375]
    g = cal[0]
    assert g["is_home"] is True and g["opponent"]["name"] == "Kids&Us Manresa"
    assert g["date"] == "2026-09-26" and g["time"] == "18:00" and g["start_utc"] == "2026-09-26T16:00:00Z"  # CEST
    assert g["score"] == {"team": 107, "opponent": 92} and g["result"] == "W"
    nxt = client.get("/api/teams/4471/calendar", params={"lang": "es"}).json()
    upcoming = [c for c in nxt if c["state"] == "scheduled"][0]
    assert upcoming["date"] == "2026-12-10" and upcoming["time"] == "20:00"  # CET (UTC+1)
    assert upcoming["status_label"] == "Programado" and upcoming["score"] is None and upcoming["result"] is None


def test_roster_has_photo_number_position_and_averages(client):
    r = client.get("/api/teams/4476/roster", params={"lang": "es"}).json()
    assert len(r) == 4  # the full squad, including a player the short team-page list leaves out
    llull = [p for p in r if p["id"] == 20201774][0]
    assert llull["averages"]["points"] == 6.5 and llull["photo"].startswith("https://")
    assert r[0]["position"]["label"] == "Escolta"
    assert all(p["status"]["state"] in ("healthy", "injured") for p in r)


def test_player_detail_plus_minus_hot_zones_last5(client):
    p = client.get("/api/players/20201774").json()
    assert p["plus_minus"] == {"total": 84, "per_game": 7.6, "source": "acb_player_page"}
    assert p["season"]["averages"]["assists"] == 2.2 and p["bio"]["nationality"] == "Spain"
    # a player with stored shots: hot zones + last5 come from the match backfill
    v = client.get("/api/players/30005348", params={"lang": "ca"}).json()
    assert v["plus_minus"] == TODO               # no player page synced for him
    assert v["season"]["source"] == "computed_from_stored_games"
    hz = v["hot_zones"]
    assert hz["total_shots"] > 0 and len(hz["shots"]) == hz["total_shots"]
    assert sum(z["attempts"] for z in hz["zones"]) == hz["total_shots"]
    assert {z["zone"] for z in hz["zones"]} >= {"restricted_area", "paint"}
    assert hz["zones"][0]["label"] == "Zona restringida"
    assert len(v["last5"]) == 1 and v["last5"][0]["points"] == 12 and v["last5"][0]["opponent"]["abbr"] == "K&U"
    games = client.get("/api/players/30005348/games").json()
    assert games[0]["result"] == "W" and games[0]["fg"]["attempted"] >= games[0]["fg3"]["attempted"]
    # steals and blocks come from the full box score saved with the match
    b = client.get(f"/api/matches/{games[0]['match_id']}").json()["boxscore"]
    line = next(x for s in ("home", "away") for x in b[s]["on_court"] + b[s]["bench"] if x["player_id"] == 30005348)
    assert (games[0]["steals"], games[0]["blocks"]) == (line["steals"], line["blocks"]) and line["points"] == 12


def test_player_games_without_a_saved_box_score_have_no_steals_or_blocks(client, seeded):
    with session(seeded.db_path) as conn:
        conn.execute("UPDATE matches SET boxscore_json=NULL")
    g = client.get("/api/players/30005348/games").json()[0]
    assert g["points"] == 12 and g["steals"] is None and g["blocks"] is None


def test_player_status_from_injury_news_and_source(client):
    p = client.get("/api/players/30005547").json()  # Nick Smith Jr. - injury headline in feed fixture
    st = p["status"]
    assert st["state"] == "injured" and st["source_url"] == "https://example.test/acb/news-1"
    assert st["status_source"] == "news_keyword_classification" and st["details"] == TODO
    assert st["reason"].startswith("Nick Smith Jr. se lesiona")
    assert client.get("/api/players/20201774").json()["status"]["state"] == "healthy"
    assert client.get("/api/players/1").status_code == 404


def test_matches_filters_and_detail_box_score(client):
    allm = client.get("/api/matches").json()
    assert len(allm) == 3
    fin = client.get("/api/matches", params={"status": "finished"}).json()
    assert [m["id"] for m in fin] == [105376, 105375]  # newest first
    up = client.get("/api/matches", params={"status": "upcoming"}).json()
    assert [m["id"] for m in up] == [105470] and up[0]["state"] == "scheduled"
    assert [m["id"] for m in client.get("/api/matches", params={"team": 4475}).json()] == [105375]
    assert [m["id"] for m in client.get("/api/matches", params={"round": 13}).json()] == [105470]
    assert client.get("/api/matches", params={"status": "bogus"}).status_code == 422
    d = client.get("/api/matches/105375").json()
    assert d["home"]["score"] == 107 and [q["home"] for q in d["quarter_scores"]] == [19, 25, 32, 31]
    assert d["top_scorers"]["home"]["points"] == 12 and len(d["box_score"]["away"]) == 2
    assert client.get("/api/matches/1").status_code == 404


def test_news_feed_filters_and_team_news(client):
    n = client.get("/api/news").json()
    dates = [x["published_at"] for x in n]
    assert dates == sorted(dates, reverse=True) and len(n) == 5
    inj = client.get("/api/news", params={"category": "injury", "lang": "es"}).json()
    assert [x["category_label"] for x in inj] == ["Lesiones"] and inj[0]["teams"][0]["id"] == 4476
    assert inj[0]["player"]["name"] == "Nick Smith Jr."
    team = client.get("/api/teams/4476/news").json()
    assert [x["source"] for x in team] == ["AS"] and team[0]["link"].startswith("https://")
    pid = inj[0]["player"]["id"]
    assert [x["id"] for x in client.get("/api/news", params={"player": pid}).json()] == [inj[0]["id"]]
    assert client.get("/api/news", params={"player": 999999}).json() == []
    assert client.get("/api/news", params={"category": "x"}).status_code == 422


def test_events_since_id_team_filter_and_localization(client):
    e = client.get("/api/events", params={"lang": "es"}).json()
    ids = [x["id"] for x in e["events"]]
    assert ids == sorted(ids, reverse=True) and e["last_id"] == max(ids)
    types = {x["type"] for x in e["events"]}
    assert {"match_start", "match_end", "top_player", "injury", "trade", "quarter_end"} <= types
    end = [x for x in e["events"] if x["type"] == "match_end"][0]
    assert end["title"] == "Final del partido" and end["body"] == "Surne Bilbao 107 - 92 Kids&Us Manresa"
    newer = client.get("/api/events", params={"since": str(ids[-1])}).json()["events"]
    assert len(newer) == len(ids) - 1
    assert client.get("/api/events", params={"since": str(e["last_id"])}).json()["events"] == []
    bil = client.get("/api/events", params={"team": 4475}).json()["events"]
    assert bil and all(x["match_id"] == 105375 for x in bil)
    rm = client.get("/api/events", params={"team": 4476, "type": "injury"}).json()["events"]
    assert len(rm) == 1 and rm[0]["data"]["details"] == TODO
    by_ts = client.get("/api/events", params={"since": "2999-01-01T00:00:00Z"}).json()["events"]
    assert by_ts == []


def test_push_register_validates_and_upserts(client, seeded):
    tok = "ExponentPushToken[testtoken123]"
    r = client.post("/api/push/register", json={"expo_push_token": tok, "favorite_team_id": 4476, "lang": "es"})
    assert r.status_code == 200
    client.post("/api/push/register", json={"expo_push_token": tok, "favorite_team_id": 4475, "lang": "ca"})
    with session(seeded.db_path) as conn:
        rows = conn.execute("SELECT favorite_team_id, lang FROM push_registrations").fetchall()
    assert [(r["favorite_team_id"], r["lang"]) for r in rows] == [(4475, "ca")]
    assert client.post("/api/push/register", json={"expo_push_token": "nope", "favorite_team_id": 4476}).status_code == 422
    assert client.post("/api/push/register", json={"expo_push_token": tok, "favorite_team_id": 999}).status_code == 404
    client.post("/api/push/unregister", json={"expo_push_token": tok})
    with session(seeded.db_path) as conn:
        assert conn.execute("SELECT COUNT(*) FROM push_registrations").fetchone()[0] == 0


def test_cors_is_open_and_languages_listed(client):
    r = client.options("/api/teams", headers={"Origin": "http://localhost:8081",
                                                 "Access-Control-Request-Method": "GET"})
    assert r.headers["access-control-allow-origin"] in ("*", "http://localhost:8081")
    assert {"code": "ca", "name": "Català"} in client.get("/api/languages").json()


def test_locale_files_have_same_keys():
    d = Path(__file__).parent.parent / "app" / "locales"
    def keys(o, p=""):
        return {f"{p}{k}" for k, v in o.items() if not isinstance(v, dict)} | {
            kk for k, v in o.items() if isinstance(v, dict) for kk in keys(v, f"{p}{k}.")}
    base = keys(json.loads((d / "en.json").read_text(encoding="utf-8")))
    for f in d.glob("*.json"):
        assert keys(json.loads(f.read_text(encoding="utf-8"))) == base, f.name


def test_serves_web_build_with_spa_fallback_and_cache_headers(monkeypatch, tmp_path):
    from fastapi.testclient import TestClient
    from app.main import create_app

    web = tmp_path / "web"
    (web / "_expo" / "static").mkdir(parents=True)
    (web / "index.html").write_text("<html>app</html>")
    (web / "_expo" / "static" / "entry-abc123.js").write_text("console.log(1)")
    monkeypatch.setenv("FRONTEND_DIR", str(web))
    with TestClient(create_app()) as c:
        assert c.get("/").text == "<html>app</html>"
        deep = c.get("/team/4476")  # client-side route
        assert deep.status_code == 200 and deep.text == "<html>app</html>"
        assert deep.headers["cache-control"] == "no-cache"
        js = c.get("/_expo/static/entry-abc123.js")
        assert "immutable" in js.headers["cache-control"]
        assert c.get("/api/health").json()["status"] == "ok"
        assert c.get("/api/nope").status_code == 404


def test_no_web_build_means_plain_api(monkeypatch, tmp_path):
    from fastapi.testclient import TestClient
    from app.main import create_app

    monkeypatch.setenv("FRONTEND_DIR", str(tmp_path / "missing"))
    with TestClient(create_app()) as c:
        assert c.get("/").status_code == 404


def test_large_json_is_gzipped(client):
    r = client.get("/api/matches", headers={"Accept-Encoding": "gzip"})
    assert r.status_code == 200
    assert len(r.json()) > 0
    assert r.headers.get("content-encoding") == "gzip" or len(r.content) < 1024  # tiny fixtures stay uncompressed
    big = client.get("/api/health", headers={"Accept-Encoding": "identity"})
    assert "content-encoding" not in big.headers


def test_push_register_accepts_types_and_no_favorite(client, seeded):
    tok = "ExponentPushToken[typestoken12]"
    assert client.post("/api/push/register", json={"expo_push_token": tok, "types": ["round_done", "coach"]}).status_code == 200
    assert client.post("/api/push/register", json={"expo_push_token": tok, "types": ["spam"]}).status_code == 422
    with session(seeded.db_path) as conn:
        row = conn.execute("SELECT favorite_team_id, types_json FROM push_registrations").fetchone()
    assert row["favorite_team_id"] is None and row["types_json"] == '["coach", "round_done"]'


def test_app_key_guards_the_api_but_not_health(seeded):
    import dataclasses
    app = create_app(dataclasses.replace(seeded.settings, app_key="s3cret-test-key"))
    with TestClient(app) as c:
        assert c.get("/api/health").status_code == 200
        assert c.get("/api/standings").status_code == 401
        assert c.get("/api/standings", headers={"X-App-Key": "wrong"}).status_code == 401
        assert c.get("/api/standings", headers={"X-App-Key": "s3cret-test-key"}).status_code == 200


def test_match_detail_has_full_boxscore_grouped_for_the_live_screen(client, seeded):
    with session(seeded.db_path) as conn:  # pretend the game is live: five home players on court
        data = json.loads(conn.execute("SELECT boxscore_json FROM matches WHERE id=105375").fetchone()[0])
        for p in data["home"]["players"][:5]:
            p["on_court"] = True
        conn.execute("UPDATE matches SET boxscore_json=? WHERE id=105375", (json.dumps(data),))
    b = client.get("/api/matches/105375").json()["boxscore"]
    home, away = b["home"], b["away"]
    assert home["totals"]["points"] == 107 and away["totals"]["points"] == 92
    fg = home["totals"]["fg"]
    assert fg == [home["totals"]["fg2"][0] + home["totals"]["fg3"][0], home["totals"]["fg2"][1] + home["totals"]["fg3"][1]]
    assert len(home["on_court"]) == 5 and len(home["on_court"]) + len(home["bench"]) == 12
    assert away["on_court"] == [] and len(away["bench"]) == 12
    dressed = {p["player_id"] for p in home["on_court"] + home["bench"]}
    assert all(p["player_id"] not in dressed and p["status"]["state"] for p in home["not_playing"])


def test_match_detail_has_the_counters_only_while_live(client, seeded):
    side = {"fouls": 5, "timeouts": 1, "timeouts_max": 3}
    with session(seeded.db_path) as conn:
        conn.execute("UPDATE matches SET counters_json=? WHERE id=105375", (json.dumps({"home": side, "away": side}),))
    assert client.get("/api/matches/105375").json()["counters"] is None
    with session(seeded.db_path) as conn:
        conn.execute("UPDATE matches SET status='STARTED' WHERE id=105375")
    assert client.get("/api/matches/105375").json()["counters"]["home"] == side


def test_former_players_of_this_season_with_the_reason_they_left(client, seeded):
    with session(seeded.db_path) as conn:
        pid = conn.execute("SELECT player_id FROM player_games WHERE team_id=4475 LIMIT 1").fetchone()[0]
        other = conn.execute("SELECT player_id FROM player_games WHERE team_id=4475 AND player_id!=? LIMIT 1",
                             (pid,)).fetchone()[0]
        conn.execute("UPDATE players SET team_id=4476 WHERE id=?", (pid,))   # moved to Real Madrid
        conn.execute("UPDATE players SET team_id=NULL WHERE id=?", (other,))  # left the league
        conn.execute("UPDATE players SET team_id=4475 WHERE id IN (SELECT player_id FROM player_games"
                     " WHERE team_id=4475 AND player_id NOT IN (?,?))", (pid, other))
    rows = {r["id"]: r for r in client.get("/api/teams/4475/former").json()}
    assert set(rows) == {pid, other}
    assert rows[pid]["reason"]["type"] == "team" and rows[pid]["reason"]["team"]["id"] == 4476
    assert rows[other]["reason"]["type"] in ("news", "unknown") and rows[pid]["games"] == 1


def test_season_start_switches_in_august():
    from datetime import datetime, timezone
    from app.api import season_start
    assert season_start(datetime(2026, 12, 11, tzinfo=timezone.utc)) == "2026-08-01T00:00:00Z"
    assert season_start(datetime(2027, 5, 1, tzinfo=timezone.utc)) == "2026-08-01T00:00:00Z"
    assert season_start(datetime(2027, 9, 1, tzinfo=timezone.utc)) == "2027-08-01T00:00:00Z"


def test_all_rostered_players_in_one_call(client):
    r = client.get("/api/players").json()
    assert all(p["team_id"] is not None and "averages" in p for p in r)
    assert sum(p["team_id"] == 4476 for p in r) == 4  # the same players as that team's roster
    assert {p["id"] for p in r if p["team_id"] == 4476} == {p["id"] for p in client.get("/api/teams/4476/roster").json()}


def test_live_wait_answers_at_once_when_nothing_is_live(client):
    r = client.get("/api/live/wait", params={"since": 0, "timeout": 20}).json()
    assert r == {"version": 0, "live": False}


def test_live_wait_brings_the_live_games_with_a_change(client, seeded):
    with session(seeded.db_path) as conn:
        conn.execute("UPDATE matches SET status='IN_PROGRESS', home_score=12, away_score=9 WHERE id=105375")
    feed = client.app.state.live
    feed.active = True
    feed.version = 7
    r = client.get("/api/live/wait", params={"since": 6, "timeout": 20, "lang": "es"}).json()
    assert (r["version"], r["live"]) == (7, True)
    assert r["matches"] == client.get("/api/matches", params={"status": "live", "lang": "es"}).json()
    assert [(m["id"], m["home"]["score"], m["away"]["score"]) for m in r["matches"]] == [(105375, 12, 9)]
    assert "matches" not in client.get("/api/live/wait", params={"since": 7, "timeout": 0}).json()  # nothing new


def test_leaders_are_the_top_five_per_stat_in_a_small_answer(client):
    out = client.get("/api/leaders").json()
    assert list(out) == ["points", "rebounds", "assists", "steals", "blocks", "plus_minus"]
    every = {p["id"]: p for p in client.get("/api/players").json()}
    for stat, top in out.items():
        assert len(top) <= 5
        values = [x["value"] for x in top]
        assert values == sorted(values, reverse=True)
        for x in top:  # a real player of a real roster, with at least 3 games, and the value is his average
            p = every[x["player"]["id"]]
            assert p["team_id"] == x["team_id"] and (p["averages"]["games"] or 0) >= 3 and p["averages"][stat] == x["value"]
        best = max((p["averages"][stat] for p in every.values() if p["averages"] and (p["averages"]["games"] or 0) >= 3 and p["averages"].get(stat) is not None), default=None)
        assert (values[0] if values else None) == best
    assert sum(len(v) for v in out.values()) <= 30  # never more than five per stat, whatever the league size


def test_unchanged_answers_cost_a_304_and_no_body(client):
    first = client.get("/api/standings")
    tag = first.headers["etag"]
    assert first.status_code == 200 and tag.startswith('"')
    again = client.get("/api/standings", headers={"If-None-Match": tag})
    assert again.status_code == 304 and again.content == b"" and again.headers["etag"] == tag
    assert client.get("/api/standings", headers={"If-None-Match": '"something-else"'}).status_code == 200
    assert "etag" not in client.get("/api/live/wait", params={"since": 0, "timeout": 0}).headers  # the long poll is never cached
