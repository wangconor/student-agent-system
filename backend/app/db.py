import asyncpg
from .config import settings

_pool: asyncpg.Pool | None = None


async def pool() -> asyncpg.Pool:
    global _pool
    if _pool is None:
        _pool = await asyncpg.create_pool(settings.database_url, min_size=1, max_size=5)
    return _pool


async def fetch(query: str, *args):
    p = await pool()
    return await p.fetch(query, *args)


async def fetchrow(query: str, *args):
    p = await pool()
    return await p.fetchrow(query, *args)


async def execute(query: str, *args):
    p = await pool()
    return await p.execute(query, *args)
