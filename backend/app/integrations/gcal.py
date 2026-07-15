"""Google Calendar for Ops — service account.

Ops can create, update, and delete events, but every one of those writes runs only
from an APPROVED Ops ticket (the approval gate lives in tickets/ops per CLAUDE.md
rule #2). Reads (list_events) are unrestricted so Ops knows what's already scheduled.

Setup (one-time, done by the user):
  1. Enable the Google Calendar API in the Cloud project that owns the service account.
  2. Share a Google Calendar with the service account's email, "Make changes to events".
  3. Put that calendar's ID in .env as GOOGLE_CALENDAR_ID.
"""
import datetime as dt
import urllib.parse

from google.oauth2 import service_account
from googleapiclient.discovery import build

from ..config import settings

SCOPES = ["https://www.googleapis.com/auth/calendar.events"]


def configured() -> bool:
    return bool(settings.google_calendar_id)


def embed_url(tz: str = "") -> str | None:
    """A read-only embed URL for the configured calendar (shown in an iframe when the
    user opens the board). Display only — no write path, so the read-only guarantee holds.
    The calendar must be viewable by the signed-in user (or shared public) for it to load."""
    if not settings.google_calendar_id:
        return None
    params = {"src": settings.google_calendar_id, "mode": "WEEK"}
    if tz:
        params["ctz"] = tz
    return "https://calendar.google.com/calendar/embed?" + urllib.parse.urlencode(params)


def _service():
    creds = service_account.Credentials.from_service_account_file(
        settings.google_application_credentials, scopes=SCOPES
    )
    return build("calendar", "v3", credentials=creds, cache_discovery=False)


def create_event(title: str, start_iso: str, end_iso: str, description: str = "") -> dict:
    """Insert one event on the configured calendar. start_iso/end_iso are ISO-8601
    datetimes; Ops emits them with a timezone offset."""
    svc = _service()
    body = {
        "summary": title or "Study block",
        "description": description or "",
        "start": {"dateTime": start_iso},
        "end": {"dateTime": end_iso},
    }
    return svc.events().insert(calendarId=settings.google_calendar_id, body=body).execute()


def list_events(days: int = 21, max_results: int = 25) -> list[dict]:
    """Upcoming events on the configured calendar (so Ops can reference/edit them)."""
    svc = _service()
    now = dt.datetime.now(dt.timezone.utc)
    resp = svc.events().list(
        calendarId=settings.google_calendar_id,
        timeMin=now.isoformat(), timeMax=(now + dt.timedelta(days=days)).isoformat(),
        singleEvents=True, orderBy="startTime", maxResults=max_results,
    ).execute()
    out = []
    for e in resp.get("items", []):
        s, en = e.get("start", {}), e.get("end", {})
        out.append({"id": e["id"], "title": e.get("summary", ""),
                    "start": s.get("dateTime") or s.get("date"),
                    "end": en.get("dateTime") or en.get("date")})
    return out


def update_event(event_id: str, title: str | None = None,
                 start_iso: str | None = None, end_iso: str | None = None) -> dict:
    """Patch an existing event (only from an approved Ops ticket)."""
    svc = _service()
    body: dict = {}
    if title is not None:
        body["summary"] = title
    if start_iso:
        body["start"] = {"dateTime": start_iso}
    if end_iso:
        body["end"] = {"dateTime": end_iso}
    return svc.events().patch(
        calendarId=settings.google_calendar_id, eventId=event_id, body=body,
    ).execute()


def delete_event(event_id: str) -> dict:
    """Delete an event (only from an approved Ops ticket)."""
    svc = _service()
    svc.events().delete(calendarId=settings.google_calendar_id, eventId=event_id).execute()
    return {"id": event_id, "deleted": True}
