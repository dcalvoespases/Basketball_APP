"""Polite HTTP fetcher: browser User-Agent, redirects, a minimum interval between request starts per host
(or per named lane, e.g. the fast lane for live games), small TTL cache with a size limit.
With ACB_OFFLINE=1 it never touches the network."""
import asyncio
import logging
import time

import httpx

log = logging.getLogger("acb.fetch")
CACHE_CHARS = 4_000_000  # a page is ~0.5 M characters and 1 MB of memory; the server has 256 MB for everything


class OfflineError(RuntimeError):
    """Raised instead of a network call when ACB_OFFLINE=1."""


class Fetcher:
    def __init__(self, user_agent: str, min_interval: float = 2.0, offline: bool = False,
                 client: httpx.AsyncClient | None = None, lanes: dict[str, float] | None = None):
        self.offline = offline
        self.min_interval = min_interval
        self.lanes = lanes or {}  # lane name -> its own minimum interval (live games skip the background queue)
        self._client = client or httpx.AsyncClient(
            headers={"User-Agent": user_agent, "Accept-Language": "es-ES,es;q=0.9,en;q=0.5"},
            follow_redirects=True, timeout=httpx.Timeout(30.0), http2=False)
        self._next_ok: dict[str, float] = {}
        self._locks: dict[str, asyncio.Lock] = {}
        self._cache: dict[str, tuple[float, str]] = {}  # url -> (expiry, text), oldest first

    async def get(self, url: str, ttl: float = 20.0, lane: str | None = None) -> str:
        if self.offline:
            raise OfflineError(f"offline mode, not fetching {url}")
        hit = self._cache.get(url)
        if hit and time.monotonic() < hit[0]:
            return hit[1]
        # one queue per site (acb.com and live.acb.com run side by side), unless the caller names its own lane
        key = lane if lane in self.lanes else httpx.URL(url).host
        gap = self.lanes.get(key, self.min_interval)
        async with self._locks.setdefault(key, asyncio.Lock()):  # reserve the next start slot
            now = time.monotonic()
            start = max(now, self._next_ok.get(key, 0))
            self._next_ok[key] = start + gap
        if start > now:
            await asyncio.sleep(start - now)
        resp = await self._client.get(url)  # outside the lock: several live games are fetched side by side
        resp.raise_for_status()
        text = resp.text
        self._remember(url, text, ttl)
        return text

    def _remember(self, url: str, text: str, ttl: float) -> None:
        now = time.monotonic()
        self._cache.pop(url, None)  # so a re-read page counts as the newest
        self._cache = {u: hit for u, hit in self._cache.items() if hit[0] > now}
        self._cache[url] = (now + ttl, text)
        size = sum(len(t) for _, t in self._cache.values())
        while size > CACHE_CHARS:
            size -= len(self._cache.pop(next(iter(self._cache)))[1])

    async def aclose(self) -> None:
        await self._client.aclose()
