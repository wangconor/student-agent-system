# Setup Guide — Student Command Center

A multi-agent schoolwork assistant. An orchestrator ("Dispatch") routes your requests to specialist agents that plan your week around Canvas due dates and grades, search your class notes (RAG), give writing and code feedback, and organize your Drive — all shown in a live dashboard (2D floorplan + optional 3D room). Anything that writes to the outside world (like calendar events) always pauses for your approval.

**The app is already fully built** — this guide is just the one-time setup: create a few accounts, collect API keys, set up the database, and run it. No coding required. Budget ~30 minutes, most of it signing up for free API accounts and copy-pasting keys.

---

## 0. What you're signing up for

| Service | Used for | Cost | Required? |
|---|---|---|---|
| **Anthropic** | All the agents (Dispatch/Ops/Scout/…) run on Claude models | Pay-as-you-go (small; capped by `DAILY_TOKEN_CAP`) | **Required** — app won't start without it |
| **Supabase** | Postgres database + pgvector (ticket queue, RAG store, Canvas mirror) | Free tier is plenty | **Required** — app won't start without it |
| **Voyage AI** | Text embeddings for RAG over your notes | Free tier (200M tokens) | Needed for notes search / RAG |
| **Canvas** | Read-only sync of your courses, assignments, grades, syllabi | Free (it's your school's) | Needed for Canvas features |
| **Google Cloud** (service account) | Drive notes sync + (optional) Calendar writes for Ops | Free | Optional — Drive/Calendar features degrade gracefully if absent |

Only **Anthropic** and **Supabase** are hard requirements to boot. The rest unlock specific features and are skipped cleanly when unconfigured (Canvas/Drive syncs print `skipped: …`, calendar writes report `skipped`).

### Prerequisites on your machine
- **Python 3.11+** (`python --version`)
- **Node.js 18+** and npm (for the dashboard, `node --version`)
- Git

---

## 1. Collect your credentials

You'll paste all of these into a `.env` file in **Step 3**. Get them first.

### 1a. Anthropic API key — *required*
1. Go to <https://console.anthropic.com> → **API Keys**.
2. Create a key, copy it (starts with `sk-ant-…`).
3. Make sure the account has billing/credits enabled, or model calls will 401.

→ `ANTHROPIC_API_KEY`

### 1b. Supabase database — *required*
1. Create a free project at <https://supabase.com> (pick a region near you; set a database password and **save it**).
2. Wait for the project to finish provisioning.
3. Go to **Project Settings → Database → Connection string** and copy the **URI**.
   - It looks like `postgresql://postgres:[YOUR-PASSWORD]@db.<ref>.supabase.co:5432/postgres`.
   - Replace `[YOUR-PASSWORD]` with the database password you set. If the password has special characters (`@ : / #` etc.), URL-encode them.
   - **Use the "Direct connection" URI (port `5432`).** This app uses `asyncpg`. If your network is IPv4-only and the direct host won't resolve, use the **"Session pooler"** URI instead (also port `5432`). **Avoid the "Transaction pooler" (port `6543`)** — its prepared-statement handling breaks `asyncpg`.

→ `DATABASE_URL`

> You'll run the schema against this database in **Step 2**.

### 1c. Voyage AI embeddings — *for RAG / notes search*
1. Sign up at <https://www.voyageai.com>.
2. Create an API key.
3. Leave `EMBEDDING_MODEL=voyage-3` and `EMBEDDING_DIMS=1024` as-is — **the database schema hardcodes 1024-dimension vectors**, so don't change the model/dims unless you also change the schema.

→ `VOYAGE_API_KEY`

### 1d. Canvas — *for course/assignment/grade sync (read-only)*
1. Log into your school's Canvas.
2. **Account → Settings → Approved Integrations → "+ New Access Token"**, name it, click Generate, copy the token.
3. Your Canvas root URL is `https://<school>.instructure.com` (no trailing path).

> This app's Canvas client is **read-only by construction** — it can only `GET`. It never submits, posts, or messages on Canvas.

→ `CANVAS_BASE_URL`, `CANVAS_TOKEN`

### 1e. Google service account — *for Drive notes sync + optional Calendar writes*

One service account covers both Drive and Calendar.

1. Go to <https://console.cloud.google.com> → create a new project.
2. **APIs & Services → Library** → enable **Google Drive API** (and **Google Calendar API** if you want Ops to schedule study blocks).
3. **APIs & Services → Credentials → Create Credentials → Service Account.** Give it a name; no roles needed.
4. Open the new service account → **Keys → Add key → Create new key → JSON.** A `.json` file downloads.
5. Rename it to `service-account.json` and place it in the **`backend/` folder** of this repo (see the location note in Step 3 — the app resolves `./service-account.json` relative to where the backend runs).
6. Find the service account's **email** (ends in `…@<project>.iam.gserviceaccount.com` — it's the `client_email` field inside the JSON, or shown in the console).

**Drive notes folder:**
7. In Google Drive, create/pick the folder holding your class notes. **Share it with the service account email as "Viewer".**
   - Subfolders become course tags (e.g. `/Notes/Physics/*.pdf` → `course_tag = physics`).
8. Open the folder; the long string in the URL (`drive.google.com/drive/folders/<THIS-ID>`) is the folder ID.

→ `GOOGLE_APPLICATION_CREDENTIALS=./service-account.json`, `DRIVE_NOTES_FOLDER_ID`

**Calendar (optional — lets Ops create/edit/delete study events, each approval-gated):**
9. In Google Calendar settings, **share a calendar with the service account email, permission "Make changes to events".**
10. In that calendar's settings → **Integrate calendar → Calendar ID** (looks like an email). Copy it.

→ `GOOGLE_CALENDAR_ID`

---

## 2. Set up the Supabase database

1. In your Supabase project, open the **SQL Editor**.
2. Open [`db/schema.sql`](db/schema.sql) from this repo, copy its entire contents, paste into a new query, and **Run**.
   - This enables the `pgvector` extension and creates all tables (`tickets`, `documents`, `chunks`, `canvas_*`, `tasks`, `flashcards`, `usage_log`, …).
   - It's safe to re-run — everything uses `create … if not exists` / `add column if not exists`.
3. (Optional) Verify: **Table Editor** should now list the tables, and **Database → Extensions** should show `vector` enabled.

---

## 3. Create your `.env`

> **Location matters.** The backend runs from the `backend/` directory, and it loads `.env` (and resolves `./service-account.json`) **relative to that directory**. So your `.env` and `service-account.json` must live in **`backend/`**, not the repo root — even though the template `.env.example` sits at the repo root.

1. Copy the template into `backend/`:
   ```bash
   cp .env.example backend/.env
   ```
2. Open `backend/.env` and fill in the values you collected:

   ```ini
   # --- Required ---
   ANTHROPIC_API_KEY=sk-ant-...
   DATABASE_URL=postgresql://postgres:YOUR-PASSWORD@db.<ref>.supabase.co:5432/postgres

   # --- Models (leave as-is) ---
   ROUTER_MODEL=claude-haiku-4-5-20251001
   WORKER_MODEL=claude-sonnet-4-6

   # --- Canvas (read-only) ---
   CANVAS_BASE_URL=https://<school>.instructure.com
   CANVAS_TOKEN=...

   # --- Google Drive / Calendar (service account) ---
   GOOGLE_APPLICATION_CREDENTIALS=./service-account.json
   DRIVE_NOTES_FOLDER_ID=...
   GOOGLE_CALENDAR_ID=...            # optional; leave blank to disable calendar writes

   # --- Voyage embeddings ---
   VOYAGE_API_KEY=...
   EMBEDDING_MODEL=voyage-3
   EMBEDDING_DIMS=1024

   # --- Budget ---
   DAILY_TOKEN_CAP=2000000
   ```
3. Confirm `service-account.json` is at `backend/service-account.json`.

**Security:** keep secrets in `.env` only. `.gitignore` already excludes `.env` and `service-account.json`, so they won't be committed. Never paste these values into a chat.

---

## 4. Install and run

### Backend (two terminals)

```bash
cd backend
python -m venv .venv
# Windows PowerShell:  .venv\Scripts\Activate.ps1
# macOS/Linux:         source .venv/bin/activate
pip install -r requirements.txt

# Terminal 1 — API (http://localhost:8000)
uvicorn app.main:app --reload

# Terminal 2 — queue worker + 30-min Canvas/Drive syncs
python -m app.worker
```

> The **worker must be running** for tickets to actually execute. Without it, requests you send just sit in `queued` forever.

### Frontend (dashboard)

```bash
cd frontend
npm install
npm run dev          # http://localhost:5173
```

The dashboard talks to `http://localhost:8000` by default. To point elsewhere, copy `frontend/.env.example` → `frontend/.env.local` and set `VITE_API_URL`.

---

## 5. Smoke test

With the API running:

```bash
curl -X POST localhost:8000/sync/canvas          # expect course/assignment counts
curl localhost:8000/canvas/upcoming              # your real due dates
curl -X POST localhost:8000/sync/drive           # expect ingested doc/chunk counts (if Drive configured)
curl -X POST localhost:8000/chat -H 'content-type: application/json' \
     -d '{"message": "what do I have due this week and how should I plan it?"}'
curl localhost:8000/tickets                       # watch the ticket move queued → running → done
```

Then open the dashboard at <http://localhost:5173> and try the omnibar (press `/`).

---

## 6. Which keys unlock which features

If you skip an optional service, only that feature is affected:

| Missing | Effect |
|---|---|
| `ANTHROPIC_API_KEY` or `DATABASE_URL` | **App won't start.** Both are mandatory. |
| `VOYAGE_API_KEY` | No embeddings → notes ingestion / RAG search won't work. |
| `CANVAS_*` | `POST /sync/canvas` fails/`skipped`; no assignments, grades, or syllabi. |
| `GOOGLE_APPLICATION_CREDENTIALS` / `DRIVE_NOTES_FOLDER_ID` | Drive sync prints `skipped`; no auto-ingested notes (you can still use `POST /upload`). |
| `GOOGLE_CALENDAR_ID` | Ops calendar create/edit/delete reports `skipped`; everything else works. |

---

## 7. Troubleshooting

- **App exits immediately on startup** → a required var (`ANTHROPIC_API_KEY` / `DATABASE_URL`) is missing or your `.env` isn't in `backend/`. `pydantic-settings` raises on the missing field.
- **`FileNotFoundError: service-account.json`** → the file isn't at `backend/service-account.json`, or `GOOGLE_APPLICATION_CREDENTIALS` points somewhere else. Use `./service-account.json` and run from `backend/`, or set an absolute path.
- **Database connection errors / timeouts** → you're likely on the Transaction pooler (`:6543`) or your password isn't URL-encoded. Switch to the Direct connection or Session pooler (`:5432`) and check the password.
- **`extension "vector" does not exist` / embedding errors** → you didn't run `db/schema.sql`, or you changed `EMBEDDING_DIMS` away from `1024` (the schema's `vector(1024)` must match the model's output dimension).
- **Canvas sync returns 401** → regenerate the access token and confirm `CANVAS_BASE_URL` is just the root (`https://<school>.instructure.com`, no path).
- **Drive sync `skipped` even though configured** → confirm you shared the notes folder *with the service account's email* (not your own), and that the Drive API is enabled in the Cloud project.

---

## 8. Using it

**Full walkthrough of every agent and feature: [`USAGE.md`](USAGE.md).** The short version — with the API and worker running and the dashboard open at <http://localhost:5173>:

- **Omnibar** — press `/` and type a request ("what's due this week and how should I plan it?"). Dispatch routes it to the right specialist(s).
- **The room** — each agent has a status lamp: gray idle, blue working, amber waiting on you, red blocked. Click an agent to see its tickets and results. Toggle the 2D floorplan / 3D room from the header.
- **Approvals** — anything that writes to the outside world (e.g. creating calendar events) pauses as an amber approval card. Nothing leaves the app until you tap **Approve**.
- **Grades to review** — low-graded Canvas assignments surface with a **Plan a retake** button.
- **Feedback & review** — paste an essay (or a Google Doc URL) for writing feedback, or code (or a GitHub file URL) for a structured code review.
- **Notes** — Drive notes sync automatically every 30 minutes; use **Sync now** or **Upload notes** for ad-hoc files.
