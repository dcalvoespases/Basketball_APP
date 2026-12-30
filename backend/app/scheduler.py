"""Background loops (plain asyncio tasks). Intervals come from the environment."""
import asyncio
import logging
import time

import httpx

from datetime import datetime, timezone

from . import push, recovery, sync
from .db import session
from .sync import Ctx, run_job

log = logging.getLogger("acb.scheduler")


async def _every(seconds: float, fn, *args):
    while True:
        try:
            await fn(*args)
        except asyncio.CancelledError:
            raise
        except Exception:  # last line of defence: a loop must never die
            log.exception("loop %s crashed, continuing", getattr(fn, "__name__", fn))
        await asyncio.sleep(seconds)


async def league_loop(ctx: Ctx):
    """Standings + calendar; runs early again when a match has just finished."""
    while True:
        await run_job(ctx, "standings", sync.sync_standings)
        await run_job(ctx, "calendar", sync.sync_calendar)
        await run_job(ctx, "league_events", sync.check_league_events)
        ctx.league_dirty.clear()
        try:
            await asyncio.wait_for(ctx.league_dirty.wait(), timeout=ctx.settings.league_seconds)
        except asyncio.TimeoutError:
            pass


async def _teams_and_players_once(ctx: Ctx):
    await run_job(ctx, "teams_list", sync.sync_teams_list)
    await sync.sync_all_teams(ctx)
    await sync.sync_players(ctx)


async def teams_and_players_loop(ctx: Ctx):
    # through _every so an unexpected error (e.g. a locked database) cannot kill the loop for good
    await _every(ctx.settings.teams_seconds, _teams_and_players_once, ctx)


async def backfill_loop(ctx: Ctx):
    await asyncio.sleep(20)  # let the league data arrive first
    await _every(ctx.settings.backfill_seconds, sync.backfill_matches, ctx)


def live_pause(ctx: Ctx, spent: float) -> float:
    """Seconds until the next live poll: polls start at a steady pace, so the time the last one took counts."""
    gap = ctx.settings.live_seconds if ctx.live.active else ctx.settings.live_idle_seconds
    return max(0.5, gap - spent)


async def live_loop(ctx: Ctx):
    """Every few seconds while a game is live (or about to start), every LIVE_IDLE_SECONDS otherwise."""
    await asyncio.sleep(10)
    while True:
        began = time.monotonic()
        try:
            await sync.poll_live(ctx)
        except asyncio.CancelledError:
            raise
        except Exception:  # a loop must never die
            log.exception("live poll crashed, continuing")
        await asyncio.sleep(live_pause(ctx, time.monotonic() - began))


async def news_loop(ctx: Ctx):
    await asyncio.sleep(75)  # teams/players first so news can be attached to them
    while True:
        await run_job(ctx, "news", sync.sync_news)
        await asyncio.sleep(ctx.settings.news_seconds)


async def push_loop(ctx: Ctx):
    """Sends pending notifications as soon as a sync stores new events, and every PUSH_CHECK_SECONDS anyway."""
    async with httpx.AsyncClient() as client:
        while True:
            ctx.push_dirty.clear()
            try:
                await push.send_pending(ctx.db_path, client, ctx.settings.expo_push_url)
            except asyncio.CancelledError:
                raise
            except Exception:
                log.exception("push loop crashed, continuing")
            try:
                await asyncio.wait_for(ctx.push_dirty.wait(), timeout=ctx.settings.push_seconds)
            except asyncio.TimeoutError:
                pass


async def recovery_loop(ctx: Ctx):
    """Sweep for players who are no longer injured: once soon after a start that has not seen one in 12 h (a fresh deploy),
    then every night at 00:00 Madrid time."""
    await asyncio.sleep(120)  # after the first syncs
    with session(ctx.db_path) as conn:
        r = conn.execute("SELECT value FROM meta WHERE key='job.recoveries.ok'").fetchone()
    last = datetime.strptime(r[0], "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc) if r else None
    if last is None or (datetime.now(timezone.utc) - last).total_seconds() > 12 * 3600:
        await run_job(ctx, "recoveries", recovery.sweep_recoveries)
    while True:
        await asyncio.sleep(recovery.seconds_until(0, datetime.now(timezone.utc)))
        await run_job(ctx, "recoveries", recovery.sweep_recoveries)


async def daily_loop(ctx: Ctx):
    """Every day at 05:00 Madrid time: read the news, then every team and player again. A start needs no catch-up, the other
    loops already read everything then."""
    while True:
        await asyncio.sleep(recovery.seconds_until(5, datetime.now(timezone.utc)))
        await run_job(ctx, "daily_sweep", sync.daily_sweep)


def start(ctx: Ctx) -> list[asyncio.Task]:
    loops = [league_loop, teams_and_players_loop, backfill_loop, live_loop, news_loop, push_loop, recovery_loop, daily_loop]
    return [asyncio.create_task(fn(ctx), name=fn.__name__) for fn in loops]


async def stop(tasks: list[asyncio.Task]) -> None:
    for t in tasks:
        t.cancel()
    await asyncio.gather(*tasks, return_exceptions=True)
