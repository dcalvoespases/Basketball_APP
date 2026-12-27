# syntax=docker/dockerfile:1
# Build context is the repository root (see docker-compose.yml): the image holds API + web frontend.

# 1) Web frontend: static export with hashed filenames (the API is reached on the same origin).
FROM node:22-slim AS web
WORKDIR /web
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
ENV CI=1
RUN npx expo export --platform web

# 2) Python dependencies
FROM python:3.12-slim AS build
WORKDIR /build
COPY backend/requirements.txt .
RUN pip install --no-cache-dir --prefix=/install -r requirements.txt

# 3) Runtime
FROM python:3.12-slim
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 DATABASE_PATH=/data/acb.db FRONTEND_DIR=/app/web
# Give the memory of each parsed page back at once: by default it stays reserved and a 256 MB server runs out.
ENV MALLOC_ARENA_MAX=2 MALLOC_TRIM_THRESHOLD_=131072 MALLOC_MMAP_THRESHOLD_=131072
RUN useradd --system --uid 10001 app && mkdir /data && chown app /data
COPY --from=build /install /usr/local
WORKDIR /app
COPY backend/app ./app
COPY --from=web /web/dist ./web
VOLUME /data
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD python -c "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:8000/api/health', timeout=4).status == 200 else 1)"
# A volume mounted by Fly.io starts owned by root: take /data over, then drop to the unprivileged user for the server.
CMD ["sh", "-c", "chown app /data && exec setpriv --reuid=app --regid=app --clear-groups uvicorn app.main:create_app --factory --host 0.0.0.0 --port 8000"]
