"""Polite HTTP fetcher: browser User-Agent, redirects, per-host minimum interval, small TTL cache.
With ACB_OFFLINE=1 it never touches the network."""
import asyncio
import logging
import time

import httpx

log = logging.getLogger("acb.fetch")


class OfflineError(RuntimeError):
    """Raised instead of a network call when ACB_OFFLINE=1."""


class Fetcher:
    def __init__(self, user_agent: str, min_interval: float = 2.0, offline: bool = False,
                 client: httpx.AsyncClient | None = None):
        self.offline = offline
        self.min_interval = min_interval
        self._client = client or httpx.AsyncClient(
            headers={"User-Agent": user_agent, "Accept-Language": "es-ES,es;q=0.9,en;q=0.5"},
            follow_redirects=True, timeout=httpx.Timeout(30.0), http2=False)
        self._next_ok: dict[str, float] = {}
        self._locks: dict[str, asyncio.Lock] = {}
        self._cache: dict[str, tuple[float, str]] = {}

    async def get(self, url: str, ttl: float = 20.0) -> str:
        if self.offline:
            raise OfflineError(f"offline mode, not fetching {url}")
        hit = self._cache.get(url)
        if hit and time.monotonic() - hit[0] < ttl:
            return hit[1]
        host = ".".join(httpx.URL(url).host.split(".")[-2:])  # acb.com and live.acb.com share one limit
        lock = self._locks.setdefault(host, asyncio.Lock())
        async with lock:  # one request at a time per host, spaced by min_interval
            wait = self._next_ok.get(host, 0) - time.monotonic()
            if wait > 0:
                await asyncio.sleep(wait)
            try:
                resp = await self._client.get(url)
            finally:
                self._next_ok[host] = time.monotonic() + self.min_interval
        resp.raise_for_status()
        text = resp.text
        self._cache[url] = (time.monotonic(), text)
        if len(self._cache) > 64:
            self._cache.pop(next(iter(self._cache)))
        return text

    async def aclose(self) -> None:
        await self._client.aclose()
