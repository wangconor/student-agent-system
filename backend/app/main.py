"""FastAPI surface for the dashboard (2D fallback first, 3D room later)."""
import hashlib
import time

import fitz  # PyMuPDF
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from starlette.concurrency import run_in_threadpool

from . import db, rag, tickets
from .agents import dispatch
from .integrations import canvas, drive_sync, gcal

app = FastAPI(title="Student Command Center")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])


class ChatTurn(BaseModel):
    role: str
    content: str


class ChatIn(BaseModel):
    message: str
    history: list[ChatTurn] = []


@app.post("/chat")
async def chat(body: ChatIn):
    """Everything enters through Dispatch. `history` carries the recent omnibar
    turns so a reply to a clarifying question keeps the original context."""
    history = [t.model_dump() for t in body.history]
    return await dispatch.route(body.message, history)


@app.get("/tickets")
async def list_tickets():
    return await tickets.list_recent()


class ApprovalIn(BaseModel):
    decision: str  # approve | reject


@app.post("/tickets/{ticket_id}/approval")
async def decide(ticket_id: str, body: ApprovalIn):
    if body.decision not in {"approve", "reject"}:
        raise HTTPException(400, "decision must be approve|reject")
    row = await tickets.approve(ticket_id, body.decision)
    if row is None:
        raise HTTPException(404, "no ticket awaiting approval with that id")
    return row


class InputIn(BaseModel):
    answer: str


@app.post("/tickets/{ticket_id}/input")
async def answer_ticket(ticket_id: str, body: InputIn):
    """Answer an agent's clarifying question; re-queues the ticket with the reply."""
    if not body.answer.strip():
        raise HTTPException(400, "answer cannot be empty")
    row = await tickets.provide_input(ticket_id, body.answer)
    if row is None:
        raise HTTPException(404, "no ticket awaiting input with that id")
    return row


@app.get("/agents/status")
async def agent_status():
    """Lamp colors for every desk, derived purely from ticket state."""
    recent = await tickets.list_recent(100)
    lamps = {a: "idle" for a in ("dispatch", "ops", "scout", "chalk", "redpen", "wrench", "stacks")}
    rank = {"blocked": 5, "needs_approval": 4, "needs_input": 3, "running": 2, "queued": 1}
    color = {"blocked": "red", "needs_approval": "amber", "needs_input": "amber",
             "running": "blue", "queued": "blue"}
    best: dict[str, int] = {}
    for t in recent:
        r = rank.get(t["status"], 0)
        if r > best.get(t["assigned_to"], 0):
            best[t["assigned_to"]] = r
            lamps[t["assigned_to"]] = color[t["status"]]
    return lamps


@app.post("/sync/canvas")
async def sync_canvas_now():
    return await canvas.sync_canvas()


@app.post("/sync/drive")
async def sync_drive_now():
    return await drive_sync.sync_drive_notes()


@app.get("/canvas/upcoming")
async def upcoming():
    return await canvas.upcoming_assignments()


@app.get("/canvas/attention")
async def canvas_attention():
    """Returned assignments scored low enough to consider retaking/redoing."""
    return await canvas.returned_low()


# Cache the calendar read so the dashboard's 3s poll doesn't call Google every tick.
_cal_cache: dict = {"at": 0.0, "data": []}


@app.get("/calendar/events")
async def calendar_events():
    """Upcoming Google Calendar events for Ops' planning board. READ-ONLY (no write
    path — the approval-gated writes stay in Ops). Degrades to [] when unconfigured."""
    if not gcal.configured():
        return []
    now = time.monotonic()
    if _cal_cache["data"] and now - _cal_cache["at"] < 60:
        return _cal_cache["data"]
    try:
        data = await run_in_threadpool(gcal.list_events, 21, 12)
        _cal_cache["data"], _cal_cache["at"] = data, now
        return data
    except Exception:
        return _cal_cache["data"]  # stale-but-usable, or [] on first failure


@app.get("/calendar/embed")
async def calendar_embed(tz: str = ""):
    """Read-only embed URL for the calendar board modal (display only, no writes)."""
    return {"url": gcal.embed_url(tz)}


def _extract_text(name: str, content_type: str | None, raw: bytes) -> str:
    """Pull plain text from an uploaded PDF / markdown / text file."""
    lower = name.lower()
    if lower.endswith(".pdf") or content_type == "application/pdf":
        with fitz.open(stream=raw, filetype="pdf") as doc:
            return "\n".join(page.get_text() for page in doc)
    if lower.endswith((".md", ".markdown", ".txt")):
        return raw.decode("utf-8", errors="replace")
    raise HTTPException(400, "unsupported file type — upload a PDF, .md, or .txt")


@app.post("/upload")
async def upload_document(file: UploadFile = File(...), course_tag: str | None = Form(default=None)):
    """Ad-hoc ingestion of a PDF/markdown/text file into the RAG corpus
    (source='upload'). Re-uploading the same filename re-ingests it cleanly."""
    raw = await file.read()
    name = file.filename or "upload"
    text = _extract_text(name, file.content_type, raw)
    if not text.strip():
        raise HTTPException(422, "no extractable text found (scanned PDF? OCR is not wired yet)")
    doc_id = await rag.ingest_document(
        source="upload", source_id=name, source_hash=hashlib.md5(raw).hexdigest(),
        title=name, text=text, course_tag=(course_tag or None),
    )
    row = await db.fetchrow("select count(*) c from chunks where doc_id = $1::uuid", doc_id)
    return {"doc_id": doc_id, "title": name, "chars": len(text),
            "chunks": row["c"], "course_tag": course_tag or None}


class FeedbackIn(BaseModel):
    draft: str | None = None          # pasted draft text, OR
    gdoc_url: str | None = None       # a Google Doc link/id Red Pen will read
    assignment: str = ""             # optional rubric / prompt context
    mode: str = "feedback"           # feedback (graded, provenance-enforced) | full (non-graded)


@app.post("/feedback")
async def request_feedback(body: FeedbackIn):
    """Red Pen writing feedback. Provide `draft` text OR a `gdoc_url`. Creates a
    redpen ticket the worker runs; the integrity provenance check lives in the agent."""
    if not (body.draft or body.gdoc_url):
        raise HTTPException(400, "provide `draft` text or a `gdoc_url`")
    payload = {k: v for k, v in body.model_dump().items() if v not in (None, "")}
    return await tickets.create(
        intent="writing.feedback", assigned_to="redpen", payload=payload, created_by="user",
    )


class ReviewIn(BaseModel):
    code: str | None = None          # pasted code, OR
    github_url: str | None = None    # a public GitHub file URL Wrench will fetch
    language: str = ""
    context: str = ""               # what the code is / does


@app.post("/review")
async def request_review(body: ReviewIn):
    """Wrench code review. Provide `code` or a public `github_url`. Creates a wrench
    ticket the worker runs; Wrench never pushes or executes code."""
    if not (body.code or body.github_url):
        raise HTTPException(400, "provide `code` or a `github_url`")
    payload = {k: v for k, v in body.model_dump().items() if v not in (None, "")}
    return await tickets.create(
        intent="code.review", assigned_to="wrench", payload=payload, created_by="user",
    )
