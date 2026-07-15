"""Google Drive notes-folder sync via service account.

Setup: share the notes folder with the service account email. Subfolders
map to course tags (e.g. /Notes/Physics/*.pdf -> course_tag 'physics').

Read/sync uses a READ-ONLY service. A separate WRITE service (rename/move only,
no delete method exists) is used exclusively for organize operations, and those
only run after human approval (CLAUDE.md rule #2 — enforced in the Stacks agent).
"""
import base64
import io

import fitz  # PyMuPDF
from google.oauth2 import service_account
from googleapiclient.discovery import build
from googleapiclient.http import MediaIoBaseDownload

from .. import db, llm, rag
from ..config import settings

SCOPES = ["https://www.googleapis.com/auth/drive.readonly"]
# Write access for organize ops. The scope permits more, but this module only
# ever exposes rename_file / move_file — there is deliberately no delete path.
WRITE_SCOPES = ["https://www.googleapis.com/auth/drive"]

# OCR fallback for scanned / handwritten pages (no embedded text layer).
OCR_MAX_PAGES = 15
OCR_SYSTEM = (
    "You are an OCR engine for a student's class notes. Transcribe the page to clean, "
    "readable plain text (light markdown for headings and bullet lists). Preserve "
    "equations, numbers, units, and labels exactly. Briefly describe any diagram in "
    "[square brackets]. Output ONLY the transcription — no preamble, no commentary."
)


def _service():
    creds = service_account.Credentials.from_service_account_file(
        settings.google_application_credentials, scopes=SCOPES
    )
    return build("drive", "v3", credentials=creds, cache_discovery=False)


def _write_service():
    """Write-scoped Drive service. Used ONLY by the rename/move helpers below,
    which run only after an approved Stacks ticket."""
    creds = service_account.Credentials.from_service_account_file(
        settings.google_application_credentials, scopes=WRITE_SCOPES
    )
    return build("drive", "v3", credentials=creds, cache_discovery=False)


def can_write(file_id: str) -> dict:
    """Non-destructive check that the service account may modify a file.
    Returns the file's capabilities so we can confirm write access before offering
    to organize anything."""
    svc = _write_service()
    return svc.files().get(
        fileId=file_id, fields="id, name, capabilities/canRename, capabilities/canEdit"
    ).execute()


def rename_file(file_id: str, new_name: str) -> dict:
    """Rename a Drive file (metadata write). Deliberately the only write verb
    besides move_file; there is no delete method in this module."""
    svc = _write_service()
    return svc.files().update(fileId=file_id, body={"name": new_name}, fields="id, name").execute()


def move_file(file_id: str, add_parent: str, remove_parent: str) -> dict:
    """Move a file between folders by changing its parents (metadata write)."""
    svc = _write_service()
    return svc.files().update(
        fileId=file_id, addParents=add_parent, removeParents=remove_parent,
        fields="id, name, parents",
    ).execute()


def _list_pdfs(svc, folder_id: str, tag: str | None = None) -> list[dict]:
    out, page = [], None
    while True:
        resp = svc.files().list(
            q=f"'{folder_id}' in parents and trashed = false",
            fields="nextPageToken, files(id, name, mimeType, md5Checksum, modifiedTime)",
            pageToken=page,
        ).execute()
        for f in resp.get("files", []):
            if f["mimeType"] == "application/vnd.google-apps.folder":
                out += _list_pdfs(svc, f["id"], tag=f["name"].lower())
            elif f["mimeType"] == "application/pdf":
                f["course_tag"] = tag
                out.append(f)
        page = resp.get("nextPageToken")
        if not page:
            return out


def _download(svc, file_id: str) -> bytes:
    buf = io.BytesIO()
    downloader = MediaIoBaseDownload(buf, svc.files().get_media(fileId=file_id))
    done = False
    while not done:
        _, done = downloader.next_chunk()
    return buf.getvalue()


def _pdf_text(raw: bytes) -> str:
    """Embedded text layer via PyMuPDF (empty for scanned/handwritten PDFs)."""
    doc = fitz.open(stream=raw, filetype="pdf")
    return "\n".join(page.get_text() for page in doc)


def read_gdoc_text(file_id: str) -> str:
    """Export a Google Doc as plain text (read-only). Used by Red Pen to review a
    draft the student keeps in Google Docs. Only works on native Google Docs."""
    svc = _service()
    data = svc.files().export(fileId=file_id, mimeType="text/plain").execute()
    return data.decode("utf-8") if isinstance(data, (bytes, bytearray)) else str(data)


async def _ocr_pdf_text(raw: bytes) -> str:
    """OCR fallback for pages with no text layer: render each page and transcribe
    with a vision model. Routed through llm.call_model so the token cap applies
    (CLAUDE.md rule 6). Handwriting-capable, unlike Tesseract."""
    doc = fitz.open(stream=raw, filetype="pdf")
    pages = []
    for i, page in enumerate(doc):
        if i >= OCR_MAX_PAGES:
            break
        png = page.get_pixmap(dpi=150).tobytes("png")
        b64 = base64.b64encode(png).decode()
        resp = await llm.call_model(
            model=settings.worker_model, system=OCR_SYSTEM,
            messages=[{"role": "user", "content": [
                {"type": "image", "source": {"type": "base64",
                                             "media_type": "image/png", "data": b64}},
                {"type": "text", "text": "Transcribe this notes page."},
            ]}],
            max_tokens=1500,
        )
        pages.append(llm.text_of(resp).strip())
    return "\n\n".join(p for p in pages if p)


async def sync_drive_notes() -> dict:
    if not settings.drive_notes_folder_id:
        raise RuntimeError("DRIVE_NOTES_FOLDER_ID not set in .env")
    svc = _service()
    files = _list_pdfs(svc, settings.drive_notes_folder_id)
    ingested = skipped = ocr = 0
    for f in files:
        row = await db.fetchrow(
            "select source_hash from documents where source='drive-notes' and source_id=$1",
            f["id"],
        )
        if row and row["source_hash"] == f.get("md5Checksum"):
            skipped += 1
            continue
        raw = _download(svc, f["id"])
        text = _pdf_text(raw)
        if not text.strip():  # scanned/handwritten page → OCR fallback
            text = await _ocr_pdf_text(raw)
            if text.strip():
                ocr += 1
        if not text.strip():
            skipped += 1
            continue
        await rag.ingest_document(
            source="drive-notes", source_id=f["id"], source_hash=f.get("md5Checksum"),
            title=f["name"], text=text, course_tag=f.get("course_tag"),
        )
        ingested += 1
    return {"found": len(files), "ingested": ingested, "skipped": skipped, "ocr": ocr}
