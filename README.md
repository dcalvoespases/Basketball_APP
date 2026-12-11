# Basketball_APP

## What the app is

A personal mobile app to follow the Spanish ACB basketball league (Liga Endesa): standings, calendar and results, teams and rosters, player pages with shot hot zones and last games, news, and push notifications in three groups: favorite-team updates (match start, end of quarter, final score, top scorer, transfers, team news), injuries (your team's, or every team's) and major ACB updates (round summaries and new leader, the Copa del Rey line-up, coach changes). The backend reads the public acb.com pages and a few news feeds, stores everything in SQLite and serves a stable JSON API under `/api/v1`. Texts it generates (labels, notifications) are available in English, Spanish and Catalan.

## Technologies

- Backend (`backend/`): Python 3.12+, FastAPI, httpx, SQLite (standard library), asyncio background jobs, pytest.
- Frontend (`frontend/`): Expo SDK 58, React Native, TypeScript, expo-router, TanStack Query (cache, pull-to-refresh, offline copy), react-i18next, react-native-svg (gauges, radar, rings and the shot court), Unbounded + Archivo + Martian Mono fonts (bundled, no network), expo-notifications, Jest. One codebase for Android, iOS and web.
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

Open <http://localhost:8000/docs> for the interactive API. On Windows, if port 8000 is refused ("access forbidden" error), use another port such as 8011 in both the backend command and `EXPO_PUBLIC_API_URL`. The first start syncs standings, calendar, teams, news and then, in the background and at one request every 2 seconds, the rosters, player pages and the box score and shots of every finished match (about 15 minutes for a full season so far; the app is usable from the first seconds). Data lives in `backend/data/acb.db` (git-ignored). Optional settings are environment variables, listed in `.env.example` (for example `ACB_OFFLINE=1` never touches the network).

Main endpoints: `/api/v1/health`, `standings`, `teams`, `teams/{id}`, `teams/{id}/calendar`, `teams/{id}/roster`, `teams/{id}/news`, `players/{id}`, `players/{id}/games`, `matches`, `matches/{id}`, `news`, `events`, `push/register`. Add `?lang=es|ca|en` to get generated labels in that language.

Frontend (needs Node 20+; the backend above must be running). The app has four tabs (Standings, which opens first, Today, Calendar, News) and a gear in the top bar of every screen that opens Settings (theme: system, light or dark; language; favorite team). Black or white base with orange details; a good number is orange, red only warns. Standings colours the playoff, Copa del Rey and relegation places from `frontend/src/config/leagueRules.ts` (the sources of those rules are in that file; edit it if the rules change). The app speaks Catalan, Spanish and English (Settings tab, or the device language by default). Texts live in `frontend/src/locales/*.json`; a new language is one more JSON file plus one line in `frontend/src/i18n/languages.ts`.

Bash:

```bash
cd frontend
npm install
cp .env.example .env                 # optional: all defaults work on one machine
npm test                             # unit tests (formatting, colours, zones, i18n key parity...)
npm run typecheck && npm run lint
npx expo start --web                 # opens http://localhost:8081 with hot reload
```

PowerShell:

```powershell
cd frontend
npm install
Copy-Item .env.example .env
npm test
npm run typecheck; npm run lint
npx expo start --web
```

API address: set `EXPO_PUBLIC_API_URL` in `frontend/.env` (no `/api/v1`, no trailing slash). If it is not set, the web app in development uses `http://localhost:8000`, a phone running the dev server uses the same computer that serves the bundle on port 8000, and the exported web build uses its own origin. The value is read when Metro starts or the build runs, so restart after changing it, and do not set it when exporting the build for the backend to serve.

On a real phone with Expo Go: put the phone and the PC on the same Wi-Fi (or use Tailscale on both), start the backend listening on all interfaces (`python -m uvicorn app.main:create_app --factory --host 0.0.0.0 --port 8000`), set `EXPO_PUBLIC_API_URL=http://<PC LAN IP or Tailscale name>:8000`, run `npx expo start` and scan the QR code. Push notifications need a physical device and a development build (Expo Go on Android has no remote push); on web and simulators the app simply skips registration. The notification switches in Settings are sent to the backend with the device's push token, and the backend only sends the types that are on. League-wide alerts work without a favorite team.

Production web build (hashed file names, output in `frontend/dist`):

```bash
cd frontend && npx expo export --platform web      # Bash
```

```powershell
cd frontend; npx expo export --platform web        # PowerShell
```

The backend serves `frontend/dist` (or the folder in `FRONTEND_DIR`) at `/` when it exists, so after exporting, <http://localhost:8000> shows the app and `/api/v1` the data. The Docker image does this export itself.

## Deployment

Deployed locally with Docker Compose on the development PC (Docker Desktop). It is not exposed to the Internet; to use it from a phone, install Tailscale on the PC and the phone (no router ports opened).

```powershell
# first time only: Windows may block port 8000, so use 8011 (the file is git-ignored)
Set-Content .env "BACKEND_PORT=8011"
docker compose up -d --build        # builds API + web frontend and starts; also the command to update and to republish the frontend
docker compose logs -f backend      # follow the first sync (about 15 minutes for players, news and shots)
curl http://localhost:8011/api/v1/health
```

```bash
echo "BACKEND_PORT=8011" > .env
docker compose up -d --build
curl http://localhost:8011/api/v1/health
```

The web app is then at <http://localhost:8011> (same address as the API). Without a `.env`, the port is 8000. Data lives in the `acb-data` Docker volume, so rebuilding the image never touches it; `docker compose down -v` would delete it. Stop with `docker compose down`; it restarts by itself with Docker (`restart: unless-stopped`). From a phone with Tailscale, use `http://<pc-tailscale-name>:8011`.
