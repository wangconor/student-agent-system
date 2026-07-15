"""Anthropic client wrapper with a hard daily token cap.

All model calls in the whole system go through call_model(); that is what
makes the budget non-bypassable.
"""
import datetime as dt

import anthropic

from . import db
from .config import settings

_client = anthropic.AsyncAnthropic(api_key=settings.anthropic_api_key)


class BudgetExceeded(Exception):
    pass


async def _check_and_log(tokens: int) -> None:
    today = dt.date.today()
    row = await db.fetchrow(
        """insert into usage_log (day, tokens) values ($1, $2)
           on conflict (day) do update set tokens = usage_log.tokens + $2
           returning tokens""",
        today, tokens,
    )
    if row["tokens"] > settings.daily_token_cap:
        raise BudgetExceeded(f"Daily token cap {settings.daily_token_cap} exceeded")


async def call_model(*, model: str, system: str, messages: list[dict],
                     max_tokens: int = 2000, tools: list[dict] | None = None):
    # Pre-flight: refuse if already over budget today.
    today = dt.date.today()
    row = await db.fetchrow("select tokens from usage_log where day = $1", today)
    if row and row["tokens"] > settings.daily_token_cap:
        raise BudgetExceeded("Daily token cap already reached — the office is asleep.")

    kwargs: dict = dict(model=model, system=system, messages=messages, max_tokens=max_tokens)
    if tools:
        kwargs["tools"] = tools
    resp = await _client.messages.create(**kwargs)
    used = resp.usage.input_tokens + resp.usage.output_tokens
    await _check_and_log(used)
    return resp


def text_of(resp) -> str:
    return "\n".join(b.text for b in resp.content if b.type == "text")
