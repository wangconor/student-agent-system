"""Ops — planner. Canvas mirror is the source of truth for due dates.
Calendar WRITES require human approval (enforced via ticket status, not prompts)."""
import datetime as dt
import json

from .. import llm, tickets
from ..config import settings
from ..integrations import canvas


def _ts(value: str | None) -> dt.datetime | None:
    """Model-produced ISO strings -> datetime for asyncpg; None if unparseable."""
    if not value:
        return None
    try:
        parsed = dt.datetime.fromisoformat(value)
        return parsed if parsed.tzinfo else parsed.replace(tzinfo=dt.timezone.utc)
    except ValueError:
        return None

SYSTEM = """You are Ops, a pragmatic planner for a busy student (school, Science
Olympiad, training, engineering projects). You are given the current date, upcoming
Canvas assignments, the student's existing upcoming calendar events (each with an id),
any prior clarifications, and a request. Produce a realistic plan and, when asked,
calendar changes. Be concrete: dates, durations, what to do first. All dates you output
MUST be in the future relative to the current date/time — never invent past dates.
Reference existing events ONLY by the ids you were given.

If the request is missing an ESSENTIAL detail you cannot infer (e.g. which existing
event to move/delete, or a target time that isn't stated), ask ONE clarifying question
instead of guessing: set "clarify" and leave the plan/calendar fields empty.

Respond with ONLY JSON, no fences:
{"clarify": null or "one question if you need an essential detail",
 "plan_markdown": "the plan as markdown, or a brief note of what you changed",
 "tasks": [{"title": "...", "due_at": "ISO8601 or null", "course_tag": "..."}],
 "calendar_events": [{"title": "...", "start": "ISO8601", "end": "ISO8601"}],
 "event_updates": [{"id": "<existing event id>", "title": "...", "start": "ISO8601", "end": "ISO8601"}],
 "event_deletes": [{"id": "<existing event id>", "title": "<so the human recognizes it>"}]}
calendar_events (create), event_updates (edit), event_deletes (delete) are all DRAFTS —
a human approves before anything changes. In an update, omit the fields you aren't changing."""


def _writes_summary(plan: dict) -> str:
    parts = []
    if plan.get("calendar_events"):
        parts.append(f"create {len(plan['calendar_events'])}")
    if plan.get("event_updates"):
        parts.append(f"update {len(plan['event_updates'])}")
    if plan.get("event_deletes"):
        parts.append(f"delete {len(plan['event_deletes'])}")
    return "Calendar: " + ", ".join(parts) + " event(s)" if parts else "Apply plan"


async def _apply(ticket: dict, plan: dict) -> None:
    """Materialize a plan exactly as previewed: insert tasks once and perform the
    APPROVED calendar create/update/delete operations. Shared by the no-approval path
    and the approved re-run, so tasks are never duplicated and the result equals what
    the human saw. Per-item error capture so one failure doesn't abort the batch."""
    from .. import db
    from ..integrations import gcal
    # Preview stores creates under "events"; the no-approval path uses "calendar_events".
    creates = plan.get("calendar_events") or plan.get("events") or []
    updates = plan.get("event_updates") or []
    deletes = plan.get("event_deletes") or []

    for t in plan.get("tasks", []):
        await db.execute(
            "insert into tasks (title, due_at, course_tag, source_ticket) values ($1,$2,$3,$4)",
            t["title"], _ts(t.get("due_at")), t.get("course_tag"), ticket["id"],
        )

    created, updated, deleted = [], [], []
    if (creates or updates or deletes) and not gcal.configured():
        created = [{"title": e.get("title"), "skipped": "GOOGLE_CALENDAR_ID not set"} for e in creates]
        updated = [{"title": e.get("title"), "skipped": "GOOGLE_CALENDAR_ID not set"} for e in updates]
        deleted = [{"title": e.get("title"), "skipped": "GOOGLE_CALENDAR_ID not set"} for e in deletes]
    else:
        for e in creates:
            try:
                ev = gcal.create_event(e.get("title", ""), e.get("start"), e.get("end"), e.get("description", ""))
                created.append({"title": e.get("title"), "link": ev.get("htmlLink"), "id": ev.get("id")})
            except Exception as ex:  # noqa: BLE001
                created.append({"title": e.get("title"), "error": f"{type(ex).__name__}: {ex}"})
        for e in updates:
            try:
                ev = gcal.update_event(e.get("id"), e.get("title"), e.get("start"), e.get("end"))
                updated.append({"title": ev.get("summary"), "id": e.get("id"), "link": ev.get("htmlLink")})
            except Exception as ex:  # noqa: BLE001
                updated.append({"id": e.get("id"), "error": f"{type(ex).__name__}: {ex}"})
        for e in deletes:
            try:
                gcal.delete_event(e.get("id"))
                deleted.append({"title": e.get("title"), "id": e.get("id"), "deleted": True})
            except Exception as ex:  # noqa: BLE001
                deleted.append({"id": e.get("id"), "error": f"{type(ex).__name__}: {ex}"})

    await tickets.finish(ticket["id"], {
        "plan_markdown": plan.get("plan_markdown", ""),
        "tasks": plan.get("tasks", []),
        "calendar_events": creates,
        "created_events": created,
        "updated_events": updated,
        "deleted_events": deleted,
    })


async def run(ticket: dict) -> None:
    from ..integrations import gcal
    # Approved re-run: apply exactly the plan the human approved — no new LLM call,
    # so the outcome can't diverge from the preview and tasks aren't duplicated.
    if tickets.approved(ticket):
        await _apply(ticket, (ticket.get("result") or {}).get("preview", {}))
        return

    upcoming = await canvas.upcoming_assignments(days=14)
    existing = gcal.list_events() if gcal.configured() else []
    low = await canvas.returned_low()
    syllabi = await canvas.course_syllabi()
    payload = ticket["payload"]
    request = payload.get("request", "")
    clarifications = payload.get("clarifications", [])
    now = dt.datetime.now().astimezone()

    content = (
        f"Current date/time: {now.isoformat()} ({now.strftime('%A')})\n\n"
        f"Upcoming Canvas assignments (next 14 days):\n{json.dumps(upcoming, default=str)}\n\n"
        f"Your existing calendar events (next 21 days, reference by id):\n{json.dumps(existing, default=str)}\n\n"
    )
    if low:
        content += (f"Returned assignments scored low (retake/redo candidates):\n{json.dumps(low, default=str)}\n\n")
    if syllabi:
        content += (f"Course syllabi (for retake/resubmission policy — cite it if you plan a retake):\n"
                    f"{json.dumps(syllabi, default=str)}\n\n")
    if clarifications:
        content += f"Earlier clarifications (your questions and the student's answers):\n{json.dumps(clarifications)}\n\n"
    content += f"Request: {request}"

    resp = await llm.call_model(
        model=settings.worker_model, system=SYSTEM,
        messages=[{"role": "user", "content": content}], max_tokens=2000,
    )
    raw = llm.text_of(resp).strip().removeprefix("```json").removeprefix("```").removesuffix("```")
    out = json.loads(raw)

    # Ops needs an essential detail → pause and ask the user (input card in the UI).
    if out.get("clarify"):
        await tickets.need_input(ticket["id"], out["clarify"])
        return

    plan = {
        "plan_markdown": out.get("plan_markdown", ""),
        "tasks": out.get("tasks", []),
        "calendar_events": out.get("calendar_events", []),
        "event_updates": out.get("event_updates", []),
        "event_deletes": out.get("event_deletes", []),
    }
    if plan["calendar_events"] or plan["event_updates"] or plan["event_deletes"]:
        # Any external calendar write → pause for approval, storing the full plan so
        # the approved re-run applies exactly this (nothing is written or inserted yet).
        await tickets.need_approval(ticket["id"], {
            "summary": _writes_summary(plan),
            "events": plan["calendar_events"],
            "event_updates": plan["event_updates"],
            "event_deletes": plan["event_deletes"],
            "plan_markdown": plan["plan_markdown"],
            "tasks": plan["tasks"],
        })
        return
    await _apply(ticket, plan)
