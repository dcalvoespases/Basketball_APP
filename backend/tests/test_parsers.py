import pytest

from app import parsers
from app.parsers import SchemaError
from tests.conftest import fixture_text as fx


def test_standings_with_streaks():
    rows = parsers.parse_standings(fx("standings.html"))
    assert [r["team"]["abbr"] for r in rows] == ["RMB", "LLT", "VBC"]
    rm = rows[0]
    assert rm["position"] == 1 and rm["wins"] == 11 and rm["plus_minus"] == 223
    assert (rm["streak_type"], rm["streak_count"]) == ("W", 3)
    assert rows[2]["streak_type"] == "L"
    assert rm["team"]["logo"].startswith("https://")


def test_calendar_resolves_team_refs_and_skips_undecided_matches():
    ms = parsers.parse_calendar(fx("calendar.html"))
    assert [m["id"] for m in ms] == [105375, 105376, 105470]  # null-team placeholder dropped
    assert ms[0]["home"]["name"] == "Surne Bilbao" and ms[0]["away_score"] == 92
    assert ms[2]["status"] == "NOT_STARTED" and ms[2]["home_score"] is None and ms[2]["round"] == 13


def test_teams_list_has_page_slugs():
    ts = parsers.parse_teams_list(fx("teams.html"))
    assert {t["club_id"]: t["slug"] for t in ts} == {
        4: "surne-bilbao", 10: "kidsandus-manresa", 9: "real-madrid", 14: "unicaja"}


def test_team_page_roster_and_stadium():
    page = parsers.parse_team_page(fx("team.html"))
    assert page["stadium"]["name"] == "Movistar Arena" and page["stadium"]["capacity"] == 13109
    assert len(page["players"]) == 3
    p = page["players"][0]
    assert p["photo"].startswith("https://") and p["position_raw"] == "Escolta"


def test_squad_page_is_the_full_roster_without_inactive_licences():
    squad = parsers.parse_squad_page(fx("squad.html"))
    ids = [p["id"] for p in squad]
    assert len(ids) == 4 and 39990001 in ids and 39990002 not in ids
    assert squad[-1]["number"] == "77" and squad[-1]["position_raw"] == "Pívot"


def test_player_page_bio_and_stats_include_plus_minus():
    d = parsers.parse_player_page(fx("player.html"))
    assert d["player"]["id"] == 20201774 and d["team_id"] == 4476
    assert d["stats"]["averages"]["points"] == 6.5
    assert d["stats"]["totals"]["plusMinus"] == 84


def test_match_page_header_boxscore_and_shots_with_zones():
    m = parsers.parse_match_page(fx("match.html"))
    h = m["header"]
    assert (h["match_id"], h["status"], h["home_score"], h["away_score"]) == (105375, "FINALIZED", 107, 92)
    assert [q["home"] for q in h["quarter_scores"]] == [19, 25, 32, 31]
    assert len(m["players"]) == 4 and len(m["shots"]) == 26
    assert all(s["zone"] for s in m["shots"])
    dunks = [s for s in m["shots"] if s["is_dunk"]]
    assert dunks and all(s["zone"] == "restricted_area" for s in dunks)
    assert parsers.top_scorer(m["players"], h["home_team_id"])["points"] == 12


def test_counters_take_the_quarters_fouls_and_the_halfs_timeouts():
    def quarter(n, home, away):
        return {"quarter": n, "stats": {"timeOuts": {"home": {"title": home}, "away": {"title": away}}}}
    comp = {"statsByQuarters": [quarter(1, "1", "0"), quarter(2, "1", "0"), quarter(3, "1", "1"), quarter(4, "2", "0")]}
    head = {"currentHomeBonus": 0, "currentAwayBonus": 5}
    view = lambda q, c=comp: [tuple(s.values()) for s in parsers._counters({**head, "currentQuarter": q}, c).values()]  # noqa: E731
    assert view(2) == [(0, 2, 2), (5, 0, 2)]  # first half: both quarters
    assert view(4) == [(0, 3, 3), (5, 1, 3)]  # second half starts again
    assert view(5) == [(0, None, 1), (5, None, 1)]  # overtime not on the page yet
    assert view(1, None) == [(0, None, 2), (5, None, 2)]
    assert parsers._counters({"currentQuarter": None}, comp) is None


def test_aggregate_player_shots_counts_by_quarter():
    shots = [
        {"player_id": 1, "made": 1, "points": 2, "quarter": 1},
        {"player_id": 1, "made": 0, "points": 3, "quarter": 1},
        {"player_id": 1, "made": 1, "points": 3, "quarter": 2},
    ]
    a = parsers.aggregate_player_shots(shots)[1]
    assert (a["fga"], a["fgm"], a["tpa"], a["tpm"], a["twa"], a["twm"], a["shot_points"]) == (3, 2, 2, 1, 1, 1, 5)
    assert a["quarters"]["1"]["points"] == 2 and a["quarters"]["2"]["points"] == 3


def test_schema_changes_raise_schema_error():
    for fn in (parsers.parse_standings, parsers.parse_calendar, parsers.parse_team_page,
               parsers.parse_player_page, parsers.parse_match_page):
        with pytest.raises(SchemaError):
            fn("<html><script>self.__next_f.push([1,\"1:{\\\"nothing\\\":1}\\n\"])</script></html>")


def test_rss_parsing_images_dates_and_cdata():
    a = parsers.parse_rss(fx("feed_as.xml"), "AS")
    assert len(a) == 3 and a[0]["image"] == "https://example.test/img/1.jpg"
    assert a[0]["published_at"] == "2026-12-09T22:01:25Z"
    b = parsers.parse_rss(fx("feed_other.xml"), "MD")
    assert b[2]["image"] == "https://example.test/img/5.png"  # first <img> of the description
    assert "renueva" in b[2]["text"]
    assert parsers.parse_rss("\n" + fx("feed_as.xml"), "AS") == a  # Eurohoops starts its feed with a blank line


def test_acb_sitemap():
    items = parsers.parse_acb_sitemap(fx("sitemap_acb.xml"))
    assert items[0]["source"] == "ACB" and items[0]["published_at"] == "2026-12-10T10:38:06Z"


def test_xml_with_entities_is_rejected():
    bad = '<?xml version="1.0"?><!DOCTYPE x [<!ENTITY a "b">]><rss><channel/></rss>'
    with pytest.raises(SchemaError):
        parsers.parse_rss(bad, "bad")
