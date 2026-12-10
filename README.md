# Basketball_APP

## What the app is

A personal mobile app to follow the Spanish ACB basketball league (Liga Endesa): standings, calendar and results, teams and rosters, player pages with shot hot zones and last games, news, and live notifications (match start, end of quarter, final score, top scorer, injuries and transfers) for a favorite team. The backend reads the public acb.com pages and a few news feeds, stores everything in SQLite and serves a stable JSON API under `/api/v1`. Texts it generates (labels, notifications) are available in English, Spanish and Catalan.

## Technologies

- Backend (`backend/`): Python 3.12+, FastAPI, httpx, SQLite (standard library), asyncio background jobs, pytest.
- Frontend (`frontend/`): not built yet.
- Data: acb.com public pages (Next.js payloads) and public RSS feeds. No private API and no keys.
- Notifications: Expo push service (no secret needed).
- Packaging: multi-stage Docker image, Docker Compose.

## Run in development

Backend, Bash:

```bash
cd backend
python -m venv .venv
source .venv/Scripts/activate        # Linux/macOS: source .venv/bin/activate
pip install -r requirements-dev.txt
python -m pytest                     # tests (offline, use saved fixtures)
python -m uvicorn app.main:create_app --factory --reload --port 8000
```

Backend, PowerShell:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
python -m pytest
python -m uvicorn app.main:create_app --factory --reload --port 8000
```

Open <http://localhost:8000/docs> for the interactive API. The first start syncs standings, calendar, teams, news and then, in the background and at one request every 2 seconds, the rosters, player pages and the box score and shots of every finished match (about 15 minutes for a full season so far; the app is usable from the first seconds). Data lives in `backend/data/acb.db` (git-ignored). Optional settings are environment variables, listed in `.env.example` (for example `ACB_OFFLINE=1` never touches the network).

Main endpoints: `/api/v1/health`, `standings`, `teams`, `teams/{id}`, `teams/{id}/calendar`, `teams/{id}/roster`, `teams/{id}/news`, `players/{id}`, `players/{id}/games`, `matches`, `matches/{id}`, `news`, `events`, `push/register`. Add `?lang=es|ca|en` to get generated labels in that language.

Frontend: _to be filled in._

## Deployment

Not deployed yet. Recommended: Docker Compose on the home server, reached from the phone through Tailscale (no router ports opened).

```bash
cp .env.example .env                 # optional, defaults work
docker compose up -d --build         # builds and starts; also the command to update
docker compose logs -f backend       # follow the first sync
curl http://localhost:8000/api/v1/health
```

Data is kept in the `acb-data` Docker volume, so rebuilding the image never touches it. On the phone, install Tailscale on the server and the phone and use the server's Tailscale address (`http://<server-tailscale-name>:8000`) as the API URL.
