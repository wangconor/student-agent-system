"""Ticket CRUD + queue claiming. Postgres is the queue (SKIP LOCKED)."""
import json
from typing import Any

from . import db


def _j(row) -> dict:
    d = dict(row)
    for k in ("payload", "context_refs", "budget", "result", "approvals"):
        if isinstance(d.get(k), str):
            d[k] = json.loads(d[k])
    for k in ("id", "parent_id"):
        if d.get(k) is not None:
            d[k] = str(d[k])
    for k in ("created_at", "updated_at"):
        if d.get(k) is not None:
            d[k] = d[k].isoformat()
    return d


async def create(*, intent: str, assigned_to: str, payload: dict,
                 parent_id: str | None = None, created_by: str = "user") -> dict:
    row = await db.fetchrow(
        """insert into tickets (intent, assigned_to, payload, parent_id, created_by)
           values ($1, $2, $3, $4, $5) returning *""",
        intent, assigned_to, json.dumps(payload), parent_id, created_by,
    )
    return _j(row)


async def claim_next() -> dict | None:
    """Atomically claim the oldest queued ticket."""
    row = await db.fetchrow(
        """update tickets set status = 'running', attempts = attempts + 1,
                              updated_at = now()
           where id = (select id from tickets where status = 'queued'
                       order by created_at limit 1 for update skip locked)
           returning *"""
    )
    return _j(row) if row else None


async def finish(ticket_id: str, result: Any) -> None:
    await db.execute(
        "update tickets set status='done', result=$2, updated_at=now() where id=$1",
        ticket_id, json.dumps(result),
    )


async def need_approval(ticket_id: str, preview: Any) -> None:
    """Pause a ticket pending human approval. Non-bypassable by agents."""
    await db.execute(
        "update tickets set status='needs_approval', result=$2, updated_at=now() where id=$1",
        ticket_id, json.dumps({"preview": preview}),
    )


async def need_input(ticket_id: str, question: str) -> None:
    """Pause a ticket to ask the user a clarifying question. The UI renders an input
    box; provide_input() records the answer and re-queues the ticket."""
    await db.execute(
        "update tickets set status='needs_input', result=$2, updated_at=now() where id=$1",
        ticket_id, json.dumps({"question": question}),
    )


async def provide_input(ticket_id: str, answer: str) -> dict | None:
    """Record the user's answer to a needs_input ticket and re-queue it. The answer is
    appended to payload['clarifications'] so the agent has it (and its own question) on re-run."""
    row = await db.fetchrow(
        "select payload, result from tickets where id=$1 and status='needs_input'", ticket_id,
    )
    if row is None:
        return None
    payload = row["payload"]
    payload = json.loads(payload) if isinstance(payload, str) else dict(payload)
    result = row["result"]
    result = json.loads(result) if isinstance(result, str) else (result or {})
    clar = payload.get("clarifications", [])
    clar.append({"question": result.get("question", ""), "answer": answer})
    payload["clarifications"] = clar
    updated = await db.fetchrow(
        """update tickets set status='queued', payload=$2, result=null, updated_at=now()
           where id=$1 and status='needs_input' returning *""",
        ticket_id, json.dumps(payload),
    )
    return _j(updated) if updated else None


async def fail(ticket_id: str, error: str, attempts: int) -> None:
    status = "queued" if attempts < 2 else "blocked"  # exactly one automatic retry
    await db.execute(
        "update tickets set status=$2, error=$3, updated_at=now() where id=$1",
        ticket_id, status, error,
    )


async def approve(ticket_id: str, decision: str) -> dict | None:
    """decision: 'approve' re-queues with approval recorded; 'reject' → 'rejected'
    (a clean terminal state — a user decision, NOT a red error like 'blocked')."""
    status = "queued" if decision == "approve" else "rejected"
    row = await db.fetchrow(
        """update tickets
           set status=$2,
               approvals = approvals || jsonb_build_object('decision', $3::text, 'at', now()::text),
               updated_at = now()
           where id=$1 and status='needs_approval' returning *""",
        ticket_id, status, decision,
    )
    return _j(row) if row else None


async def list_recent(limit: int = 50) -> list[dict]:
    rows = await db.fetch("select * from tickets order by created_at desc limit $1", limit)
    return [_j(r) for r in rows]


def approved(ticket: dict) -> bool:
    return any(a.get("decision") == "approve" for a in ticket.get("approvals", []))
