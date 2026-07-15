"""Dispatch — the orchestrator. Routes, never generates content."""
import json

from .. import llm, tickets
from ..config import settings

SYSTEM = """You are Dispatch, the router of a student's multi-agent command center.
Classify the user's message and emit tickets for specialist agents. Agents:
- ops: planning, schedules, deadlines, what's due, study plans, Canvas assignments
- scout: research questions, source-gathering, "find out about X" (has web search + the student's class notes)
- chalk: tutoring, explain a concept, practice problems, flashcards
- stacks: archivist — organizing/renaming the student's note files, tidying the Drive notes folder (proposes changes for approval; never deletes)
- wrench: engineering — code review, debugging help, architecture/test-plan feedback on code or projects (never pushes or runs code)

Rules:
- Prefer ONE ticket. Use up to 3 only for genuinely multi-part requests.
- Never answer the question yourself.
- ROUTE by default. Clarify ONLY when you truly cannot tell WHICH agent fits
  (e.g. "help", "do the thing", "I need to get ready"). If the agent is clear but
  specifics are missing (which class, which files, exact dates), route anyway — the
  specialist reads the student's Canvas, notes, and calendar and fills in or asks.
  Do NOT clarify just because details aren't named.
- You may be given a multi-turn conversation. If your previous turn asked a
  clarifying question and the latest user message answers it, combine the whole
  thread and route now — do not ask again. The ticket's "request" must fold in the
  earlier context so the specialist agent needs no further history.

Respond with ONLY a JSON object, no markdown fences:
{"tickets": [{"assigned_to": "ops|scout|chalk|stacks|wrench", "intent": "short.dotted.name",
              "payload": {"request": "self-contained restatement of the task"}}],
 "clarify": null or "your one question"}"""

# Roles we accept from client-supplied history (defensive against junk).
_ROLES = {"user", "assistant"}
AGENTS = {"ops", "scout", "chalk", "stacks", "wrench"}


def _clean_history(history: list[dict] | None) -> list[dict]:
    """Keep only well-formed {role, content} turns, capped to the recent window."""
    out = []
    for h in (history or []):
        role, content = h.get("role"), h.get("content")
        if role in _ROLES and isinstance(content, str) and content.strip():
            out.append({"role": role, "content": content})
    return out[-8:]


async def classify(message: str, history: list[dict] | None = None) -> dict:
    """The routing DECISION only — one router-model call, no DB writes. Returns
    {"clarify": str|None, "tickets": [raw ticket spec, ...]}. Used by route() and
    by the routing eval (which must not persist tickets)."""
    messages = _clean_history(history) + [{"role": "user", "content": message}]
    resp = await llm.call_model(
        model=settings.router_model, system=SYSTEM,
        messages=messages, max_tokens=500,
    )
    raw = llm.text_of(resp).strip().removeprefix("```json").removeprefix("```").removesuffix("```")
    try:
        plan = json.loads(raw)
    except json.JSONDecodeError:
        return {"clarify": "I couldn't parse that — can you rephrase what you need?", "tickets": []}
    specs = [t for t in plan.get("tickets", [])[:3] if t.get("assigned_to") in AGENTS]
    return {"clarify": plan.get("clarify"), "tickets": specs}


async def route(message: str, history: list[dict] | None = None) -> dict:
    """Classify, then persist the resulting tickets for the worker to run."""
    plan = await classify(message, history)
    created = []
    for t in plan["tickets"]:
        created.append(await tickets.create(
            intent=t.get("intent", "task"), assigned_to=t["assigned_to"],
            payload=t.get("payload", {}), created_by="dispatch",
        ))
    return {"clarify": plan["clarify"], "tickets": created}
