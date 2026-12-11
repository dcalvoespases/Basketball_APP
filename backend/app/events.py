"""Event creation (idempotent through a unique key) and localized rendering."""
import json
import sqlite3
from datetime import datetime, timedelta, timezone

from . import i18n
from .parsers import top_scorer

NOT_PLAYING = {"NOT_STARTED", "UNSCHEDULED", "POSTPONED", "SUSPENDED", "CANCELLED", "CANCELED"}
TODO = "TO DO: SEARCH INFORMATION"


def now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def match_state(status: str | None) -> str:
    s = (status or "").upper()
    if s == "FINALIZED":
        return "finished"
    if s in NOT_PLAYING:
        return "unscheduled" if s == "UNSCHEDULED" else "scheduled"
    return "live"


def insert_event(conn: sqlite3.Connection, key: str, type_: str, *, match_id=None, team_id=None,
                 player_id=None, data: dict | None = None, notified: bool = False,
                 created_at: str | None = None) -> bool:
    """Insert an event; returns False (and changes nothing) if the key already exists."""
    cur = conn.execute(
        "INSERT OR IGNORE INTO events(key,type,match_id,team_id,player_id,data_json,created_at,notified)"
        " VALUES (?,?,?,?,?,?,?,?)",
        (key, type_, match_id, team_id, player_id, json.dumps(data or {}, ensure_ascii=False),
         created_at or now_iso(), 1 if notified else 0))
    return cur.rowcount == 1


def compute_match_events(header: dict, players: list[dict], names: dict[int, str]) -> list[dict]:
    """Chronological list of the events that the given match state implies (stateless)."""
    mid = header["match_id"]
    status = header["status"]
    if match_state(status) == "scheduled" or match_state(status) == "unscheduled":
        return []
    home_id, away_id = header["home_team_id"], header["away_team_id"]
    base = {"home": names.get(home_id), "away": names.get(away_id),
            "home_team_id": home_id, "away_team_id": away_id}
    out = [{"key": f"match_start:{mid}", "type": "match_start", "team_id": None,
            "data": {**base, "home_score": 0, "away_score": 0}}]

    finished = match_state(status) == "finished"
    cur_q = header.get("quarter") or 0
    time_left = (header.get("time_left") or "").strip()
    cum_h = cum_a = 0
    for qs in sorted(header.get("quarter_scores") or [], key=lambda q: q["quarter"]):
        cum_h += qs["home"] or 0
        cum_a += qs["away"] or 0
        q = qs["quarter"]
        ended = q < cur_q or (q == cur_q and not finished and time_left in ("00:00", "0:00", "00:00.0"))
        if ended:
            data = {**base, "quarter": q, "home_score": cum_h, "away_score": cum_a}
            out.append({"key": f"quarter_end:{mid}:{q}", "type": "quarter_end", "team_id": None, "data": data})
            if q == 2:
                out.extend(_top_players(mid, players, base, names, "half"))
    if finished:
        out.append({"key": f"match_end:{mid}", "type": "match_end", "team_id": None,
                    "data": {**base, "quarter": cur_q, "home_score": header["home_score"],
                             "away_score": header["away_score"]}})
        out.extend(_top_players(mid, players, base, names, "final"))
    return out


def _top_players(mid: int, players: list[dict], base: dict, names: dict, stage: str) -> list[dict]:
    out = []
    for tid in (base["home_team_id"], base["away_team_id"]):
        best = top_scorer(players, tid)
        if best:
            out.append({"key": f"top_player:{mid}:{tid}:{stage}", "type": "top_player", "team_id": tid,
                        "player_id": best["player_id"],
                        "data": {**base, "stage": stage, "team": names.get(tid), "player": best["name"],
                                 "points": best["points"]}})
    return out


def _backfill_time(started_at: str, e: dict) -> str:
    """Approximate when an event happened, for a match first seen after it ended."""
    t = datetime.fromisoformat(started_at.replace("Z", "+00:00"))
    mins = {"match_start": 0, "quarter_end": 30 * (e["data"].get("quarter") or 0)}.get(e["type"], 120)
    return (t + timedelta(minutes=mins)).strftime("%Y-%m-%dT%H:%M:%SZ")


def store_match_events(conn: sqlite3.Connection, match_id: int, events: list[dict],
                       started_at: str | None = None) -> int:
    """Insert computed events. The first time a match is seen, older events are silent
    (no push), and everything is silent for a match that is already finished. A match first
    seen when already finished gets its events dated at match time (not now) and no half-time
    top scorer, which would only repeat the final box score."""
    first_seen = conn.execute("SELECT 1 FROM events WHERE match_id=? LIMIT 1", (match_id,)).fetchone() is None
    finished = any(e["type"] == "match_end" for e in events)
    backfill = first_seen and finished
    if backfill:
        events = [e for e in events if not e["key"].endswith(":half")]
    new = 0
    for i, e in enumerate(events):
        silent = first_seen and (finished or i < len(events) - 1)
        at = _backfill_time(started_at, e) if backfill and started_at else None
        if insert_event(conn, e["key"], e["type"], match_id=match_id, team_id=e.get("team_id"),
                        player_id=e.get("player_id"), data=e["data"], notified=silent, created_at=at):
            new += 1
    return new


# ------------------------------------------------------------ league-wide

# Mirrors frontend/src/config/leagueRules.ts (sources are listed there): host + best 7 others after round 17.
COPA = {"cut_round": 17, "places": 8, "host_name": "Valencia Basket"}
POSTPONED_AFTER = timedelta(days=7)  # a game this long after its round's first game was moved: ignore it
QUIET_AFTER = timedelta(hours=30)    # a round that ended longer ago than this is recorded silently


def _meta(conn, key: str) -> str | None:
    r = conn.execute("SELECT value FROM meta WHERE key=?", (key,)).fetchone()
    return r["value"] if r else None


def _set_meta(conn, key: str, value: str) -> None:
    conn.execute("INSERT INTO meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
                 (key, value))


def _ts(iso: str) -> datetime:
    return datetime.fromisoformat(iso.replace("Z", "+00:00"))


def completed_rounds(conn) -> dict[int, str]:
    """Rounds whose games are all final -> start time of their last game (postponed games ignored)."""
    by_round: dict[int, list] = {}
    for m in conn.execute("SELECT round, status, start_utc FROM matches WHERE status!='UNSCHEDULED'"
                          " AND start_utc IS NOT NULL"):
        by_round.setdefault(m["round"], []).append(m)
    done = {}
    for rnd, ms in by_round.items():
        first = min(_ts(m["start_utc"]) for m in ms)
        counted = [m for m in ms if _ts(m["start_utc"]) - first <= POSTPONED_AFTER]
        if counted and all(m["status"] == "FINALIZED" for m in counted):
            done[rnd] = max(m["start_utc"] for m in counted)
    return done


def league_round_events(conn, now: datetime | None = None) -> list[str]:
    """After a round ends: a summary (or 'new leader'), and once the Copa del Rey line-up is decided.
    The first run only records where the season is, so a fresh database does not replay old rounds."""
    now = now or datetime.now(timezone.utc)
    done = completed_rounds(conn)
    table = conn.execute("SELECT s.position, s.wins, s.losses, t.id, t.name, t.short_name FROM standings s"
                         " JOIN teams t ON t.id=s.team_id ORDER BY s.position").fetchall()
    if not done or not table:
        return []
    latest = max(done)
    prev = _meta(conn, "league.last_round")
    leader = table[0]
    created: list[str] = []
    if prev is not None and latest > int(prev):
        ended = _ts(done[latest]) + timedelta(hours=2)
        silent = now - ended > QUIET_AFTER
        prev_leader = _meta(conn, "league.leader")
        etype = "new_leader" if prev_leader and int(prev_leader) != leader["id"] else "round_done"
        line = table[min(7, len(table) - 1)]
        data = {"round": latest, "leader": leader["name"], "record": f"{leader['wins']}-{leader['losses']}",
                "eighth": line["name"], "eighth_record": f"{line['wins']}-{line['losses']}"}
        if insert_event(conn, f"round:{latest}", etype, team_id=leader["id"], data=data, notified=silent,
                        created_at=ended.strftime("%Y-%m-%dT%H:%M:%SZ") if silent else None):
            created.append(etype)
        if int(prev) < COPA["cut_round"] <= latest:
            host = [r for r in table if r["name"] == COPA["host_name"]]
            others = [r for r in table if r["name"] != COPA["host_name"]][:COPA["places"] - len(host)]
            teams = ", ".join(r["short_name"] or r["name"] for r in host + others)
            if insert_event(conn, f"copa:{COPA['cut_round']}", "copa_set", data={"teams": teams}, notified=silent):
                created.append("copa_set")
    if prev is None or latest > int(prev):
        _set_meta(conn, "league.last_round", str(latest))
        _set_meta(conn, "league.leader", str(leader["id"]))
    return created


# ---------------------------------------------------------------- rendering

def render_event(row: sqlite3.Row | dict, lang: str | None) -> dict:
    data = json.loads(row["data_json"] or "{}")
    etype = row["type"]
    params = {k: ("" if v is None else v) for k, v in data.items()}
    return {
        "title": i18n.t(f"event.{etype}.title", lang, **{"quarter": "", "team": "", **params}),
        "body": i18n.t(f"event.{etype}.body", lang, **{"headline": "", "player": "", "points": "",
                                                        "home": "", "away": "", "home_score": "",
                                                        "away_score": "", **params}),
        "data": data,
    }
