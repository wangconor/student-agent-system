"""Canvas LMS integration — READ-ONLY BY CONSTRUCTION.

HARD RULE (see CLAUDE.md): this client exposes only GET. Do not add
post/put/delete methods. A Canvas personal token grants full account
access, so read-only must be enforced here in code, not in prompts.
"""
import datetime as dt
import json
import re

import httpx

from .. import db
from ..config import settings


def _ts(value: str | None) -> dt.datetime | None:
    """Canvas returns ISO-8601 strings ('2026-07-10T04:59:59Z'); asyncpg needs
    datetime objects for timestamptz params."""
    if not value:
        return None
    parsed = dt.datetime.fromisoformat(value)
    return parsed if parsed.tzinfo else parsed.replace(tzinfo=dt.timezone.utc)


class CanvasReadOnlyClient:
    def __init__(self) -> None:
        if not settings.canvas_base_url or not settings.canvas_token:
            raise RuntimeError("CANVAS_BASE_URL / CANVAS_TOKEN not set in .env")
        self._base = settings.canvas_base_url.rstrip("/") + "/api/v1"
        self._headers = {"Authorization": f"Bearer {settings.canvas_token}"}

    async def get(self, path: str, params: dict | None = None) -> list | dict:
        """The only HTTP verb this client will ever have."""
        results: list = []
        url = f"{self._base}{path}"
        async with httpx.AsyncClient(headers=self._headers, timeout=30) as client:
            while url:
                r = await client.get(url, params=params)
                r.raise_for_status()
                data = r.json()
                if isinstance(data, dict):
                    return data
                results.extend(data)
                url = r.links.get("next", {}).get("url")  # pagination
                params = None
        return results


RETAKE_SYSTEM = (
    "You read a course syllabus and extract its retake / redo / resubmission GRADE THRESHOLD — "
    "the score at or below which a student may retake or redo an assessment. Respond with ONLY "
    'JSON: {"retake_threshold": <fraction between 0 and 1, or null if none stated>}. '
    "Examples: 'may retake if you score below 70%' -> 0.70; 'failing grades (under 60%)' -> 0.60; "
    "no retake policy stated -> null."
)


async def _extract_retake_threshold(syllabus_text: str) -> float | None:
    """Parse a course's retake grade threshold from its syllabus (cheap router-model
    call, honors the token cap). Returns a fraction 0-1, or None if no policy stated."""
    from .. import llm
    from ..config import settings
    if not syllabus_text.strip():
        return None
    try:
        resp = await llm.call_model(
            model=settings.router_model, system=RETAKE_SYSTEM,
            messages=[{"role": "user", "content": syllabus_text[:4000]}], max_tokens=60,
        )
        raw = llm.text_of(resp).strip().removeprefix("```json").removeprefix("```").removesuffix("```")
        v = json.loads(raw).get("retake_threshold")
        if v is None:
            return None
        v = float(v)
        if v > 1:  # model returned a percent like 70 instead of 0.70
            v /= 100
        return v if 0 < v <= 1 else None
    except Exception:
        return None


async def sync_canvas() -> dict:
    """Mirror courses, assignments (+ own submission state), announcements."""
    c = CanvasReadOnlyClient()
    # include[]=syllabus_body pulls each course syllabus (used for retake policy).
    courses = await c.get(
        "/courses", {"enrollment_state": "active", "include[]": "syllabus_body", "per_page": 50})
    n_assign = n_announce = 0
    for course in courses:
        if "name" not in course:
            continue
        # Re-parse the retake threshold only when the syllabus is new or changed.
        new_syllabus = course.get("syllabus_body")
        existing = await db.fetchrow(
            "select syllabus_body, retake_threshold from canvas_courses where id=$1", course["id"])
        threshold = existing["retake_threshold"] if existing else None
        if new_syllabus and (existing is None or existing["syllabus_body"] != new_syllabus or threshold is None):
            threshold = await _extract_retake_threshold(_strip_html(new_syllabus))
        await db.execute(
            """insert into canvas_courses (id, name, course_code, syllabus_body, retake_threshold, raw, synced_at)
               values ($1,$2,$3,$4,$5,$6,now())
               on conflict (id) do update set
                 name=$2, course_code=$3, syllabus_body=$4, retake_threshold=$5, raw=$6, synced_at=now()""",
            course["id"], course.get("name"), course.get("course_code"),
            new_syllabus, threshold, json.dumps(course),
        )
        assignments = await c.get(
            f"/courses/{course['id']}/assignments",
            {"include[]": "submission", "per_page": 100},
        )
        for a in assignments:
            sub = a.get("submission") or {}
            # "graded" = teacher has returned it (workflow_state == 'graded').
            graded = sub.get("workflow_state") == "graded"
            await db.execute(
                """insert into canvas_assignments
                     (id, course_id, name, due_at, points_possible, html_url,
                      submitted, score, grade, graded, raw, synced_at)
                   values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,now())
                   on conflict (id) do update set
                     name=$3, due_at=$4, points_possible=$5, html_url=$6,
                     submitted=$7, score=$8, grade=$9, graded=$10, raw=$11, synced_at=now()""",
                a["id"], course["id"], a.get("name"), _ts(a.get("due_at")),
                a.get("points_possible"), a.get("html_url"),
                bool(sub.get("submitted_at")), sub.get("score"),
                sub.get("grade"), graded, json.dumps(a),
            )
            n_assign += 1
        announcements = await c.get(
            "/announcements",
            {"context_codes[]": f"course_{course['id']}", "per_page": 20},
        )
        for an in announcements:
            await db.execute(
                """insert into canvas_announcements (id, course_id, title, message, posted_at, raw, synced_at)
                   values ($1,$2,$3,$4,$5,$6,now())
                   on conflict (id) do update set title=$3, message=$4, synced_at=now()""",
                an["id"], course["id"], an.get("title"), an.get("message"),
                _ts(an.get("posted_at")), json.dumps(an),
            )
            n_announce += 1
    return {"courses": len(courses), "assignments": n_assign, "announcements": n_announce}


def _strip_html(html: str | None) -> str:
    if not html:
        return ""
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", html)).strip()


async def returned_low(default_threshold: float = 0.7) -> list[dict]:
    """Graded (returned) assignments scored below their course's retake threshold —
    the fraction parsed from that course's syllabus, or `default_threshold` if the
    syllabus states none. Candidates the student may want to retake/redo."""
    rows = await db.fetch(
        """select a.id, a.name, a.score, a.points_possible, a.grade, a.html_url,
                  c.name as course, coalesce(c.retake_threshold, $1) as threshold
           from canvas_assignments a left join canvas_courses c on c.id = a.course_id
           where a.graded = true and a.points_possible > 0 and a.score is not null
             and a.score / a.points_possible < coalesce(c.retake_threshold, $1)
           order by a.score / a.points_possible asc""",
        default_threshold,
    )
    return [
        dict(r) | {"pct": round(r["score"] / r["points_possible"] * 100),
                   "threshold_pct": round(r["threshold"] * 100)}
        for r in rows
    ]


async def course_syllabi(max_chars: int = 1200) -> list[dict]:
    """Plain-text course syllabi (HTML stripped, truncated) for planning context —
    e.g. so Ops can look up a retake/resubmission policy."""
    rows = await db.fetch(
        "select name, syllabus_body from canvas_courses where syllabus_body is not null and syllabus_body <> ''",
    )
    return [{"course": r["name"], "syllabus": _strip_html(r["syllabus_body"])[:max_chars]} for r in rows]


async def upcoming_assignments(days: int = 14) -> list[dict]:
    rows = await db.fetch(
        """select a.name, a.due_at, a.points_possible, a.submitted, a.html_url,
                  c.name as course
           from canvas_assignments a left join canvas_courses c on c.id = a.course_id
           where a.due_at between now() and now() + ($1 || ' days')::interval
             and a.submitted = false
           order by a.due_at""",
        str(days),
    )
    return [dict(r) | {"due_at": r["due_at"].isoformat() if r["due_at"] else None} for r in rows]
