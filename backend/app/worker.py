"""Queue worker: claims tickets, runs agents, retries once, schedules syncs.
Run alongside the API:  python -m app.worker"""
import asyncio
import traceback

from . import tickets
from .agents import AGENTS
from .integrations import canvas, drive_sync

SYNC_EVERY_S = 30 * 60


async def _run_one() -> bool:
    t = await tickets.claim_next()
    if t is None:
        return False
    handler = AGENTS.get(t["assigned_to"])
    if handler is None:
        await tickets.fail(t["id"], f"no agent named {t['assigned_to']}", attempts=99)
        return True
    try:
        await handler(t)
    except Exception as e:  # one automatic retry, then blocked (red lamp)
        traceback.print_exc()
        await tickets.fail(t["id"], f"{type(e).__name__}: {e}", attempts=t["attempts"])
    return True


async def _sync_loop() -> None:
    while True:
        for name, fn in (("canvas", canvas.sync_canvas), ("drive", drive_sync.sync_drive_notes)):
            try:
                print(f"[sync:{name}]", await fn())
            except Exception as e:
                print(f"[sync:{name}] skipped: {e}")
        await asyncio.sleep(SYNC_EVERY_S)


async def main() -> None:
    asyncio.create_task(_sync_loop())
    print("worker up — polling for tickets")
    while True:
        worked = await _run_one()
        if not worked:
            await asyncio.sleep(1.0)


if __name__ == "__main__":
    asyncio.run(main())
