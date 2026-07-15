# Frontend — 2D dashboard (Phase 1)

The Phase 1 "2D fallback dashboard" from `docs/design.md` §5: the room's floorplan
rendered as agent cards, driven entirely by the same backend state API the future
3D room will read. **No feature may exist only in 3D** — this dashboard is the source
of truth for behavior.

## Stack

Vite + React + TypeScript + zustand + Tailwind. No 3D dependencies here by design.

## Run

```bash
# 1. Backend must be running first (see repo README):
#    cd backend && uvicorn app.main:app --reload      # :8000
#    python -m app.worker                              # queue worker (separate terminal)

# 2. Then the dashboard:
cd frontend
npm install
npm run dev          # http://localhost:5173
```

The dashboard talks to `http://localhost:8000` by default. To point elsewhere, copy
`.env.example` → `.env.local` and set `VITE_API_URL`.

> Note: without the **worker** running, tickets you create sit in `queued` (the room
> shows their agent lamp blue) but never execute. Start `python -m app.worker` to see
> agents actually run, produce results, and pause for approval.

## What it does

- **The room** — 7 agent cards in the `docs/design.md` §5 floorplan (Dispatch central,
  specialists on the walls). Red Pen / Wrench / Stacks are shown dimmed with a `v1`
  tag until their backend agents land.
- **Status lamps** — polled from `GET /agents/status` every 3s: gray idle, blue
  working, amber needs-approval, red blocked.
- **Omnibar** — press `/` anywhere to focus; sends to `POST /chat` (Dispatch routes).
- **Approvals** — `needs_approval` tickets render as cards with an event preview and
  one-tap **Approve / Reject** → `POST /tickets/{id}/approval`.
- **Ticket panel** — recent tickets with expandable results; click an agent card to
  filter to that agent.
- **Sync now** — header buttons hit `POST /sync/canvas` and `POST /sync/drive`.

## Layout of `src/`

| File | Responsibility |
|---|---|
| `api.ts` | thin `fetch` wrappers over the backend endpoints |
| `store.ts` | zustand store: poll loop, chat, approvals, sync (shared by any renderer) |
| `agents.ts` | agent metadata + floorplan grid coordinates |
| `ticketView.ts` | ticket → display text / status badges (pure helpers) |
| `components/` | `Floorplan`, `AgentCard`, `Lamp`, `SidePanel`, `TicketItem`, `ApprovalCard`, `Omnibar`, `SyncButtons` |

When the 3D room is built (Phase 4) it reads this same `store.ts` — it's a renderer,
not new architecture.
