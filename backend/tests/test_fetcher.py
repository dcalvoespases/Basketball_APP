import asyncio

import httpx
import pytest

from app import fetcher


@pytest.fixture
def web(monkeypatch):
    """A Fetcher on a fake site and a clock moved by hand."""
    class Clock:
        now = 0.0

        def monotonic(self):
            return self.now

    clock, asked = Clock(), []

    def answer(request):
        asked.append(request.url.path)
        return httpx.Response(200, text="x" * 1_000_000)

    monkeypatch.setattr(fetcher, "time", clock)
    client = httpx.AsyncClient(transport=httpx.MockTransport(answer))
    return fetcher.Fetcher("test", min_interval=0, client=client), clock, asked


def get(f, path, ttl):
    return asyncio.run(f.get(f"https://site.test{path}", ttl=ttl))


def test_page_is_reused_only_within_its_ttl(web):
    f, clock, asked = web
    get(f, "/a", 60)
    clock.now = 59
    get(f, "/a", 60)
    assert asked == ["/a"]
    clock.now = 60
    get(f, "/a", 60)
    assert asked == ["/a", "/a"]


def test_expired_pages_do_not_stay_in_memory(web):
    f, clock, _ = web
    get(f, "/a", 2)
    get(f, "/b", 600)
    clock.now = 10
    get(f, "/c", 2)
    assert [u[-2:] for u in f._cache] == ["/b", "/c"]


def test_kept_pages_never_pass_the_size_limit(web):
    f, _, asked = web
    for i in range(30):
        get(f, f"/{i}", 3600)
    assert sum(len(t) for _, t in f._cache.values()) <= fetcher.CACHE_CHARS
    get(f, "/29", 3600)
    assert asked.count("/29") == 1  # the newest page is still there
