# Basketball_APP

## What the app is

A personal mobile app to follow the Spanish ACB basketball league (Liga Endesa): standings, calendar and results, a screen for every game (preview with an estimated result before it, live box score during it, full player stats after it), teams and rosters, player pages with shot hot zones and last games, news, adding upcoming games to Google Calendar, and push notifications in three groups: favorite-team updates (match start, end of quarter, final score, top scorer, transfers, team news), injuries (your team's, or every team's) and major ACB updates (round summaries and new leader, the Copa del Rey line-up, coach changes). The backend reads the public acb.com pages and a few news feeds, stores everything in SQLite and serves a stable JSON API under `/api`. Texts it generates (labels, notifications) are available in English, Spanish and Catalan.

## Technologies

- Backend (`backend/`): Python 3.12+, FastAPI, httpx, SQLite (standard library), asyncio background jobs, pytest.
- Frontend (`frontend/`): Expo SDK 58, React Native, TypeScript, expo-router, TanStack Query (cache, pull-to-refresh, offline copy), react-i18next, react-native-svg (court lines and the shot court), Unbounded + Archivo fonts (bundled, no network), expo-notifications, Jest. One codebase for Android, iOS and web.
- Data: acb.com public pages (Next.js payloads) and public RSS feeds. No private API and no keys.
- Notifications: Expo push service, Firebase Cloud Messaging for Android delivery.
- Calendar: Google Calendar API, signed in from the phone with PKCE (no server involved).
- Packaging: multi-stage Docker image, Docker Compose; Fly.io for the always-on backend; EAS Build for the Android APK.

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

Open <http://localhost:8000/docs> for the interactive API. On Windows, if port 8000 is refused ("access forbidden" error), use another port such as 8011 in both the backend command and `EXPO_PUBLIC_API_URL`. The first start syncs standings, calendar, teams, news and then, in the background at one request every 2 seconds per site, the rosters with every player's season stats (one statistics page per team, about 2 minutes), the player pages and the box score and shots of every finished match (about 15 minutes for a full season so far; the app is usable from the first seconds). While a game is live (or starts within 15 minutes) the backend reads it from live.acb.com every 3 seconds on its own fast lane, never queued behind the background jobs, and the app keeps one request open (`/live/wait`) that the backend answers with the new score the moment a score, clock or quarter changes, so open screens show it at once; notifications about the game go out as soon as they are stored. Every night at 00:00 (Madrid time), and once after a start that has not seen a sweep in 12 hours, a sweep looks for players still marked injured who are back: it checks the ACB box scores, the EuroLeague and EuroCup box scores (public statistics service) and Google News headlines, and an injury article older than that evidence no longer counts (a newer one does). Every day at 05:00 (Madrid time) another sweep reads the current news and then every team's roster and information and every player page again, whatever their age (about 15 minutes). Every news check (every 10 minutes) also re-reads the roster of each team named in fresh news, and a headline saying a player leaves a club ("separan sus caminos", "rescinde", "parts ways"...) takes him off that roster at once, even while acb.com still lists him. Data lives in `backend/data/acb.db` (git-ignored). Optional settings are environment variables, listed in `.env.example` (for example `ACB_OFFLINE=1` never touches the network).

Main endpoints: `/api/health`, `standings`, `teams`, `teams/{id}`, `teams/{id}/calendar`, `teams/{id}/roster`, `teams/{id}/news`, `leaders` (the top five per stat), `players` (everyone on a roster), `players/{id}`, `players/{id}/games`, `matches`, `matches/{id}`, `live/wait` (long poll: answers when a live game changes), `news`, `events`, `push/register`. Add `?lang=es|ca|en` to get generated labels in that language. Every answer carries an `ETag`: a client that sends it back in `If-None-Match` gets an empty `304` when nothing changed.

Frontend (needs Node 20+; the backend above must be running). The app has five tabs: Standings (opens first), Today, Calendar, News and, at the far right, Settings (language, theme: system, light or dark, favorite team, notifications, Google Calendar). Black or white base with one orange mark for what is yours or live; wins and good numbers are green, losses and bad numbers red. Each screen shows one main thing above a halfway line and plain lists below it; rarer facts open when you tap their line. Standings marks the playoff and relegation places, and lists the Copa del Rey ones, from `frontend/src/config/leagueRules.ts` (the sources of those rules are in that file; edit it if the rules change). Today keeps the latest news folded until you open it. On an upcoming game's screen, *Going?* marks that you attend it: the game then says so in every list and its day has an orange dot in the calendar (kept on the phone only). A live game has a *Landscape* button at the top right: it turns the phone on its side and shows both scores, the clock, the team fouls of the quarter, the timeouts taken in the half and the ten players on court. The app speaks Catalan, Spanish and English (Settings tab, or the device language by default). Texts live in `frontend/src/locales/*.json`; a new language is one more JSON file plus one line in `frontend/src/i18n/languages.ts`.

Bash:

```bash
cd frontend
npm install
cp .env.example .env                 # optional: all defaults work on one machine
npm test                             # unit tests (formatting, colours, zones, i18n key parity, launch crashes...)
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

API address: set `EXPO_PUBLIC_API_URL` in `frontend/.env` (no `/api`, no trailing slash). If it is not set, the web app in development uses `http://localhost:8000`, a phone running the dev server uses the same computer that serves the bundle on port 8000, and the exported web build uses its own origin. The value is read when Metro starts or the build runs, so restart after changing it, and do not set it when exporting the build for the backend to serve.

On a real phone with Expo Go: put the phone and the PC on the same Wi-Fi (or use Tailscale on both), start the backend listening on all interfaces (`python -m uvicorn app.main:create_app --factory --host 0.0.0.0 --port 8000`), set `EXPO_PUBLIC_API_URL=http://<PC LAN IP or Tailscale name>:8000`, run `npx expo start` and scan the QR code. Push notifications need a physical device and a development build (Expo Go on Android has no remote push); on web and simulators the app simply skips registration. The notification switches in Settings are sent to the backend with the device's push token, and the backend only sends the types that are on. League-wide alerts work without a favorite team.

### Home-screen widget (Android and iOS)

The "Next match" widget shows the next game of the favorite team (or of the league when there is none): the home crest on the left, the away crest on the right, and the time and day (DD/MM) between them, in the app's light or dark theme; tapping it opens that game. It is native code, so it needs a development build, not Expo Go, and a new APK/IPA to ship (an `eas update` cannot add it). The app hands the widget its data when it is open, and a background task refreshes it about every 15 minutes while the app is closed (iOS also switches to the following game by itself at tip-off).

Try it on an Android phone (it is a normal build of the app, so it installs over the current one). Easiest, no Android tooling needed (the build runs in the cloud, then install the APK it gives you):

```bash
cd frontend && npx eas-cli@latest build --platform android --profile apk      # Bash
```

```powershell
cd frontend; npx eas-cli@latest build --platform android --profile apk        # PowerShell
```

Then long-press the home screen, open Widgets, and drag "ACB Basketball > Next match" onto it. Building on the PC instead (`npx expo run:android`, phone plugged in with USB debugging) works on Mac/Linux; on Windows it can fail on the 260-character path limit, so turn on long paths first or keep the project in a short folder such as `C:\b`. iOS widgets cannot be built on Windows: use `--platform ios` through EAS with an Apple Developer account and a registered device.

Production web build (hashed file names, output in `frontend/dist`):

```bash
cd frontend && npx expo export --platform web      # Bash
```

```powershell
cd frontend; npx expo export --platform web        # PowerShell
```

The backend serves `frontend/dist` (or the folder in `FRONTEND_DIR`) at `/` when it exists, so after exporting, <http://localhost:8000> shows the app and `/api` the data. The Docker image does this export itself.

## Deployment

Two parts: the **backend on Fly.io** (always on, so scores, news and notifications keep working with the PC off) and the **Android APK built with EAS** (Expo's build service), which talks to that backend. The local Docker Compose setup below stays available for development.

Cost: Fly.io bills by usage and needs a card. One `shared-cpu-1x` 256 MB machine running all month is about $2.2 and the 1 GB volume about $0.15, so **about $2.5 a month**. EAS builds are free (the Free plan includes a monthly number of Android builds). Firebase (needed for Android push) is free.

### 1. Backend on Fly.io (once)

Run from the repository root. `flyctl` is installed for your user (it adds itself to your PATH).

```powershell
iwr https://fly.io/install.ps1 -useb | iex          # install flyctl, then open a new terminal
fly auth signup                                      # or: fly auth login (add a card in the dashboard)
$env:FLY_APP = "acb-<something-unique>"              # the app name; the URL becomes https://<name>.fly.dev
fly apps create $env:FLY_APP
fly volumes create acb_data --size 1 --region fra --yes
# random API key, kept in a variable so it never appears in the history; reused for the APK below
$b = New-Object byte[] 24; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); $k = ($b | % { $_.ToString('x2') }) -join ''
fly secrets set APP_KEY=$k --stage
fly deploy
curl.exe https://$env:FLY_APP.fly.dev/api/health
```

```bash
curl -L https://fly.io/install.sh | sh
fly auth signup
export FLY_APP=acb-<something-unique>
fly apps create "$FLY_APP"
fly volumes create acb_data --size 1 --region fra --yes
k=$(openssl rand -hex 24)
fly secrets set "APP_KEY=$k" --stage
fly deploy
curl "https://$FLY_APP.fly.dev/api/health"
```

The first full sync (players, shots, news) takes a while; standings and calendar arrive in minutes. Follow it with `fly logs`. **Update the backend:** set `FLY_APP` again in a new terminal and run `fly deploy`. The database lives on the `acb_data` volume and survives deploys. With `APP_KEY` set, the API answers only requests carrying it (the APK does), so the web page at the Fly address does not load data; use the APK or the local setup.

### 2. Android APK with EAS (once, then one command per new version)

Needs: the Expo account, a free Firebase project for push, and the `$k` / `$FLY_APP` from step 1 in the same terminal (if you closed it, make a new key and run `fly secrets set` again).

1. Firebase: in <https://console.firebase.google.com> create a project, add an **Android app** with package name `com.acbbasketball.app`, download `google-services.json`. Then in Project settings, Service accounts, **Generate new private key** (a JSON file). Keep both files **outside** this folder (they are git-ignored anyway).
2. Link the project and give EAS the settings (PowerShell; in Bash use `$FLY_APP`, `"$k"` and Bash paths):

```powershell
cd frontend
npx eas-cli@latest login
npx eas-cli@latest init
# init prints the project id and says it cannot edit app.config.js; store the id in app.json with:
node -e "const j=require('./app.json');j.expo.extra={...j.expo.extra,eas:{projectId:process.argv[1]}};require('fs').writeFileSync('app.json',JSON.stringify(j,null,2)+'\n')" PASTE-PROJECT-ID
npx eas-cli@latest env:create --environment preview --name EXPO_PUBLIC_API_URL --value https://$env:FLY_APP.fly.dev --visibility plaintext
npx eas-cli@latest env:create --environment preview --name EXPO_PUBLIC_APP_KEY --value $k --visibility sensitive
npx eas-cli@latest env:create --environment preview --name GOOGLE_SERVICES_JSON --type file --value "C:\path\to\google-services.json" --visibility secret
npx eas-cli@latest credentials -p android
#   -> profile "apk" -> Google Service Account -> Push Notifications (FCM V1) -> upload the private key JSON
```

3. Build and install:

```powershell
npx eas-cli@latest build --platform android --profile apk
```

The build runs on Expo's servers (about 10-20 minutes) and ends with a link and a QR code. Open it on the phone, download the APK and install it (allow "install unknown apps" for the browser). In the app, open Settings, choose a favorite team and allow notifications. **New version of the app:** run the same build command again and install the new APK over the old one (the data in the backend is untouched).

4. **Quick updates without a new APK (EAS Update).** Screen and text changes reach installed phones over the air. Run this in `frontend/`:

```powershell
npx eas-cli@latest update --channel preview --environment preview --message "what changed"
```

The next time the app is opened (or brought back to the front) it downloads the update and shows **"Tap this to update"**; tapping restarts it on the new version. An update reaches only APKs built after this was set up, with the same `version` in `app.json`. A change to native parts (a new Expo module, permissions, the icon) still needs a new build: raise `version` in `app.json` and run step 3 again.

### 3. Google Calendar (optional, once)

Each person connects **their own** Google account from the app: Settings → Google Calendar → *Connect Google account*. Once connected, every upcoming game with a confirmed time shows an "Add to Google Calendar" button; the game goes in as "Home vs Away", from tip-off to 2 h 30 later, orange, with one reminder 30 minutes before. Tapping the check again updates the event. Everything happens on the phone: the sign-in uses PKCE (no secret anywhere), the Google token stays in the phone's secure storage, and the backend never sees it. The button does not exist on the web version. It is free.

You create the Google "app" once (it is the same for all users):

1. In <https://console.cloud.google.com> create a project, then in **APIs & Services → Library** enable **Google Calendar API**.
2. In **Google Auth Platform**: *Get started* (any app name, your email, audience **External**). In *Data access* add the scopes `.../auth/calendar.events`, `openid` and `.../auth/userinfo.email`.
   - **Quick way (testing):** leave the app in *Testing* and under *Audience → Test users* add your own Google email (up to 100). Google signs you out every 7 days; the app then shows *Connect Google account* again.
   - **Published way:** Google needs a home page and a privacy policy on a site you own. This repo ships both in `site/`, published by GitHub Pages (Settings → Pages → Source: GitHub Actions) at `https://<your-github-user>.github.io/Basketball_APP/` and `.../privacy.html`. Prove ownership in <https://search.google.com/search-console> (add the address as a URL-prefix property, choose the *HTML file* method, put the file it gives you in `site/` and push). Then in *Branding* fill the app home page and privacy policy with those two addresses, add the `github.io` authorized domain, and press *Publish app* in *Audience*. While Google has not verified the app, the sign-in shows an "unverified app" warning (choose *Advanced → Go to (app name)*). Verification is only needed for a public store release.
3. Find your build's signing fingerprint (the SHA-1 of the Android key EAS made):

```powershell
cd frontend
npx eas-cli@latest credentials -p android
#   -> profile "apk" -> Keystore -> it lists "SHA1 Fingerprint"
```

4. In *Clients* create a client of type **Android** with package name `com.acbbasketball.app` and that SHA-1, and in its advanced settings turn on **Enable custom URI scheme**. Copy the client ID (it ends in `.apps.googleusercontent.com`; it is not a secret).
5. Give it to the build and make a new APK (this step needs a new APK because the app gains native parts; later changes go out with `eas update`):

```powershell
npx eas-cli@latest env:create --environment preview --name EXPO_PUBLIC_GOOGLE_CLIENT_ID --value PASTE-CLIENT-ID --visibility plaintext
npx eas-cli@latest build --platform android --profile apk
```

For a Play Store release, create the same kind of Android client with the SHA-1 that Google Play shows under *App signing* (Play re-signs the app with its own key).

## Privacy

The app has no accounts, no ads and no analytics.
- **What the backend stores:** the public ACB data it reads, and, for the notifications you switch on in Settings, an anonymous push token for your phone with your favorite team, language and the types of alert you chose. Nothing else about you.
- **Google Calendar (optional):** if you connect it in Settings, the app asks Google for permission to add events to your calendar and nothing else. The sign-in token stays in your phone's secure storage; it is never sent to the backend or to anyone else. *Disconnect* in Settings deletes it and revokes the access, and you can also remove it at any time in your Google account's security settings.
- **Contact:** open an issue in this repository. The full policy is in `site/privacy.html`.

### Local (development PC)

Docker Compose on the development PC (Docker Desktop), not exposed to the Internet; to use it from a phone, install Tailscale on the PC and the phone (no router ports opened).

```powershell
# first time only: Windows may block port 8000, so use 8011 (the file is git-ignored)
Set-Content .env "BACKEND_PORT=8011"
docker compose up -d --build        # builds API + web frontend and starts; also the command to update and to republish the frontend
docker compose logs -f backend      # follow the first sync (about 15 minutes for players, news and shots)
curl http://localhost:8011/api/health
```

```bash
echo "BACKEND_PORT=8011" > .env
docker compose up -d --build
curl http://localhost:8011/api/health
```

The web app is then at <http://localhost:8011> (same address as the API). Without a `.env`, the port is 8000. Data lives in the `acb-data` Docker volume, so rebuilding the image never touches it; `docker compose down -v` would delete it. Stop with `docker compose down`; it restarts by itself with Docker (`restart: unless-stopped`).
