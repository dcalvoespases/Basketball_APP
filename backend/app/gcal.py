"""Google Calendar: each phone connects its own Google account through Google's sign-in page (OAuth web
flow, handled by this server), then games are added to that account's main calendar as orange events
with one reminder 30 minutes before tip-off. The refresh token stays in the server database only."""
import base64
import html
import json
import re
import secrets
import time
from datetime import datetime, timedelta
from urllib.parse import urlencode

import httpx
from fastapi import APIRouter, Header, HTTPException, Query, Request
from fastapi.responses import HTMLResponse, RedirectResponse
from pydantic import BaseModel

from . import i18n
from .api import Conn, team_brief

AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
TOKEN_URL = "https://oauth2.googleapis.com/token"
REVOKE_URL = "https://oauth2.googleapis.com/revoke"
EVENTS_URL = "https://www.googleapis.com/calendar/v3/calendars/primary/events"
SCOPES = "openid email https://www.googleapis.com/auth/calendar.events"
TANGERINE = "6"  # Google's event colours have no pale orange; Tangerine is the orange one
MATCH_LENGTH = timedelta(hours=2, minutes=30)
REMINDER_MINUTES = 30
STATE_TTL = 900  # seconds to finish signing in
APP_RETURN = "acbbasketball://"  # the only place the sign-in may send the user back to (the app itself)
DEVICE_RE = re.compile(r"^[A-Za-z0-9_-]{16,64}$")

router = APIRouter(prefix="/api/v1/google")


class NotConnected(Exception):
    pass


def _device(x_device_id: str | None) -> str:
    if not x_device_id or not DEVICE_RE.match(x_device_id):
        raise HTTPException(422, "missing or malformed X-Device-Id header")
    return x_device_id


def _settings(request: Request):
    s = request.app.state.settings
    if not (s.google_client_id and s.google_client_secret):
        raise HTTPException(503, "Google Calendar is not set up on this server (GOOGLE_CLIENT_ID/SECRET)")
    return s


def _redirect_uri(request: Request) -> str:
    base = request.app.state.settings.public_url or str(request.base_url).rstrip("/")
    return f"{base}/api/v1/google/callback"


def _client(request: Request) -> httpx.AsyncClient:
    return httpx.AsyncClient(transport=request.app.state.google_transport, timeout=20)


def event_body(summary: str, start_utc: str) -> dict:
    start = datetime.fromisoformat(start_utc.replace("Z", "+00:00"))
    return {
        "summary": summary,
        "start": {"dateTime": start.isoformat()}, "end": {"dateTime": (start + MATCH_LENGTH).isoformat()},
        "colorId": TANGERINE,
        "reminders": {"useDefault": False, "overrides": [{"method": "popup", "minutes": REMINDER_MINUTES}]},
    }


def _email(id_token: str | None) -> str | None:
    """The account's email from the ID token Google just sent us over TLS (no signature check needed)."""
    try:
        part = id_token.split(".")[1]
        return json.loads(base64.urlsafe_b64decode(part + "=" * (-len(part) % 4)))["email"]
    except Exception:
        return None


async def _access_token(client: httpx.AsyncClient, s, refresh_token: str) -> str:
    # shortcut: one token request per added game, fine for a personal app; cache it if that ever gets busy
    r = await client.post(TOKEN_URL, data={"client_id": s.google_client_id, "client_secret": s.google_client_secret,
                                           "refresh_token": refresh_token, "grant_type": "refresh_token"})
    if r.status_code in (400, 401):  # access revoked from the Google account, or the token expired
        raise NotConnected()
    r.raise_for_status()
    return r.json()["access_token"]


async def _upsert(client: httpx.AsyncClient, token: str, event_id: str | None, body: dict) -> dict:
    """Update the event this phone already made for the game (new time, new name), or create it."""
    auth = {"Authorization": f"Bearer {token}"}
    if event_id:
        r = await client.patch(f"{EVENTS_URL}/{event_id}", headers=auth, json=body)
        if r.status_code not in (404, 410):  # 404/410: deleted in Google Calendar, make it again
            r.raise_for_status()
            return r.json()
    r = await client.post(EVENTS_URL, headers=auth, json=body)
    r.raise_for_status()
    return r.json()


def _page(title: str, text: str) -> HTMLResponse:
    return HTMLResponse(
        f"<!doctype html><meta name=viewport content='width=device-width,initial-scale=1'><title>{html.escape(title)}</title>"
        "<body style='font-family:system-ui,sans-serif;background:#111;color:#f3f3f3;display:grid;place-items:center;"
        "min-height:90vh;text-align:center;padding:24px'><div><h2 style='color:#ff7a2b'>"
        f"{html.escape(title)}</h2><p>{html.escape(text)}</p></div></body>")


# ------------------------------------------------------------------- routes

@router.get("/status")
def status(request: Request, conn=Conn, x_device_id: str | None = Header(None)):
    s = request.app.state.settings
    available = bool(s.google_client_id and s.google_client_secret)
    acc = conn.execute("SELECT email FROM google_accounts WHERE device_id=?", (_device(x_device_id),)).fetchone()
    ids = [r["match_id"] for r in conn.execute("SELECT match_id FROM google_events WHERE device_id=?", (x_device_id,))]
    return {"available": available, "connected": bool(acc), "email": acc["email"] if acc else None,
            "match_ids": ids if acc else []}


class ConnectBody(BaseModel):
    return_url: str | None = None
    lang: str | None = None


@router.post("/connect")
def connect(body: ConnectBody, request: Request, x_device_id: str | None = Header(None)):
    """The Google sign-in address to open in a browser tab."""
    s = _settings(request)
    device = _device(x_device_id)
    states = request.app.state.google_states
    now = time.time()
    for k in [k for k, v in states.items() if v["expires"] < now]:
        del states[k]
    state = secrets.token_urlsafe(32)
    back = body.return_url if body.return_url and body.return_url.startswith(APP_RETURN) else None
    states[state] = {"device": device, "return_url": back, "lang": i18n.norm_lang(body.lang, s.default_lang),
                     "expires": now + STATE_TTL}
    q = {"client_id": s.google_client_id, "redirect_uri": _redirect_uri(request), "response_type": "code",
         "scope": SCOPES, "access_type": "offline", "prompt": "consent select_account", "state": state}
    return {"url": f"{AUTH_URL}?{urlencode(q)}"}


@router.get("/callback", include_in_schema=False)
async def callback(request: Request, conn=Conn, state: str = "", code: str | None = None,
                   error: str | None = Query(None)):
    """Google sends the browser back here after sign-in (open: no app key, checked by the one-time state)."""
    s = _settings(request)
    st = request.app.state.google_states.pop(state, None)
    lang = st["lang"] if st else s.default_lang
    if not st or st["expires"] < time.time() or error or not code:
        return _page(i18n.t("google.failed_title", lang), i18n.t("google.failed", lang))
    async with _client(request) as client:
        r = await client.post(TOKEN_URL, data={
            "code": code, "client_id": s.google_client_id, "client_secret": s.google_client_secret,
            "redirect_uri": _redirect_uri(request), "grant_type": "authorization_code"})
    tok = r.json() if r.status_code == 200 else {}
    if not tok.get("refresh_token") or "calendar.events" not in tok.get("scope", ""):
        return _page(i18n.t("google.failed_title", lang), i18n.t("google.failed", lang))
    email = _email(tok.get("id_token"))
    conn.execute("INSERT INTO google_accounts(device_id,email,refresh_token,created_at) VALUES(?,?,?,datetime('now'))"
                 " ON CONFLICT(device_id) DO UPDATE SET email=excluded.email, refresh_token=excluded.refresh_token,"
                 " created_at=excluded.created_at", (st["device"], email, tok["refresh_token"]))
    conn.execute("DELETE FROM google_events WHERE device_id=?", (st["device"],))  # events of an older account
    conn.commit()
    if st["return_url"]:
        return RedirectResponse(st["return_url"], status_code=302)
    return _page(i18n.t("google.connected_title", lang), i18n.t("google.connected", lang, email=email or ""))


class EventBody(BaseModel):
    match_id: int


@router.post("/events")
async def add_event(body: EventBody, request: Request, conn=Conn, x_device_id: str | None = Header(None)):
    """Put one game in the connected calendar: "Home vs Away", tip-off to 2 h 30 later, orange, 30-min reminder."""
    s = _settings(request)
    device = _device(x_device_id)
    acc = conn.execute("SELECT refresh_token FROM google_accounts WHERE device_id=?", (device,)).fetchone()
    if not acc:
        raise HTTPException(401, "not_connected")
    m = conn.execute("SELECT m.start_utc, m.status, h.* FROM matches m JOIN teams h ON h.id=m.home_id WHERE m.id=?",
                     (body.match_id,)).fetchone()
    if not m:
        raise HTTPException(404, "match not found")
    away = conn.execute("SELECT t.* FROM matches m JOIN teams t ON t.id=m.away_id WHERE m.id=?",
                        (body.match_id,)).fetchone()
    if not m["start_utc"] or m["status"] == "FINALIZED":
        raise HTTPException(409, "the game has no start time yet or is already over")
    summary = f"{team_brief(m)['name']} vs {team_brief(away)['name']}"
    prev = conn.execute("SELECT event_id FROM google_events WHERE device_id=? AND match_id=?",
                        (device, body.match_id)).fetchone()
    try:
        async with _client(request) as client:
            token = await _access_token(client, s, acc["refresh_token"])
            ev = await _upsert(client, token, prev["event_id"] if prev else None, event_body(summary, m["start_utc"]))
    except NotConnected:
        conn.execute("DELETE FROM google_accounts WHERE device_id=?", (device,))
        conn.commit()
        raise HTTPException(401, "not_connected")
    except httpx.HTTPError as e:
        raise HTTPException(502, f"Google Calendar did not accept the event: {e}")
    conn.execute("INSERT OR REPLACE INTO google_events(device_id,match_id,event_id,created_at)"
                 " VALUES(?,?,?,datetime('now'))", (device, body.match_id, ev["id"]))
    conn.commit()
    return {"event_id": ev["id"], "link": ev.get("htmlLink")}


@router.post("/disconnect")
async def disconnect(request: Request, conn=Conn, x_device_id: str | None = Header(None)):
    device = _device(x_device_id)
    acc = conn.execute("SELECT refresh_token FROM google_accounts WHERE device_id=?", (device,)).fetchone()
    if acc:
        try:
            async with _client(request) as client:
                await client.post(REVOKE_URL, data={"token": acc["refresh_token"]})
        except httpx.HTTPError:
            pass  # forgetting it here is what matters; the user can also remove access in the Google account
    conn.execute("DELETE FROM google_accounts WHERE device_id=?", (device,))
    conn.execute("DELETE FROM google_events WHERE device_id=?", (device,))
    conn.commit()
    return {"ok": True}
