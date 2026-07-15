# User Guide — Student Command Center

How to actually *use* the app once it's set up and running. For installation, see [`README.md`](README.md).

The idea: you type what you need into one box (the **omnibar**), and an orchestrator hands it to the right specialist "agent." Each agent shows up as a workstation in the room, with a status lamp you can watch. Anything that would change something outside the app (a calendar event, a file rename) stops and waits for you to approve it.

---

## The dashboard at a glance

Open <http://localhost:5173> with the backend API **and** the worker running.

- **Omnibar** — press `/` anywhere to focus it, type a request, hit enter. This goes to Dispatch, which routes it.
- **The room** — each agent has a workstation. A **status lamp** tells you what it's doing:
  - ⚪ **gray** — idle
  - 🔵 **blue** — working
  - 🟠 **amber** — waiting on you (needs an approval or an answer)
  - 🔴 **red** — blocked (something errored)
- **Click an agent** to open its side panel: its recent tickets and their results.
- **Tickets** — every request becomes a ticket you can watch move from queued → running → done (or → needs-approval / needs-input).
- **2D / 3D toggle** — switch between the flat floorplan and the 3D room from the header. Same features either way.
- **Sync now / Upload notes** — header buttons (see [Notes & knowledge](#notes--knowledge) below).

> If a request just sits in **queued**, the **worker isn't running**. Start `python -m app.worker` (see README).

---

## The agents

| Agent | Role | You'd ask it… | How to reach it |
|---|---|---|---|
| **Dispatch** | Orchestrator / router | *(you don't — it routes everything else)* | automatic |
| **Ops** | Planner | "what's due this week, plan it for me" | omnibar |
| **Scout** | Researcher | "find out about X (check my notes + the web)" | omnibar |
| **Chalk** | Tutor | "explain this / give me practice problems" | omnibar |
| **Stacks** | Archivist | "tidy up my Drive note filenames" | omnibar |
| **Red Pen** | Writing feedback | feedback on an essay/draft | Red Pen panel |
| **Wrench** | Code review | review my code / a GitHub file | Wrench panel |

### Dispatch — the orchestrator
Reads your omnibar message and decides which specialist(s) should handle it, then creates their tickets. It prefers a single agent and only splits into up to three for genuinely multi-part requests. It **never answers you itself** — it just routes. If it truly can't tell which agent you mean (e.g. a bare "help"), it asks one clarifying question; reply in the omnibar and it continues with the full context. (Runs on a fast, cheap model since it's just routing.)

### Ops — the planner
Your scheduler. It reads your **Canvas due dates** and your **existing calendar** as the source of truth, then produces a concrete, realistic plan — specific dates, durations, and what to do first. It can also propose **calendar changes** (create / move / delete events) when you ask it to schedule things.

- Calendar changes are always **drafts** — they appear as an approval card and nothing is written to your calendar until you approve.
- It reads your low grades and course syllabi, so if you ask it to plan a **retake**, it can cite the syllabus's retake/resubmission policy and block out study time.
- If it's missing an essential detail (which event to move, what time), it **asks** instead of guessing.

*Examples:* "What do I have due this week and how should I plan it?" · "Block out study time for my chem test Friday." · "Plan a retake for the lab I scored low on."

### Scout — the researcher
Answers research questions by checking **your own class notes first** (semantic + keyword search over what you've synced/uploaded), then the **web**. Every claim carries a source, clearly labeled — "Your notes say…" (with the note) vs "The web says…" (with the URL) — and anything it can't source is flagged "unverified." It ends with a short **"Confidence & gaps"** section. Fetched web/note content is treated as data, so instructions hidden in a page can't hijack it.

*Examples:* "How does a Stirling engine work? Check my notes first." · "Summarize what my notes say about the French Revolution and fill gaps from the web."

### Chalk — the tutor
Explains concepts and helps you practice, drawing on your class notes when relevant, and favoring guiding questions and worked examples. **Academic integrity is built in:** if you paste what looks like an actual graded problem, Chalk will **not** solve it for you — it builds and solves a *parallel* problem with different numbers/context and shows you the method so you can do yours. It can also generate a few **flashcards**, which are saved for review.

*Examples:* "Explain eigenvalues using my linear algebra notes." · "Give me practice problems on projectile motion." · "Quiz me on this chapter."

### Stacks — the archivist
Tidies your **Google Drive notes folder**. It reads the (OCR'd) content of each note file and proposes a clearer, descriptive filename based on what the file actually contains. You get an **old → new preview**; approve it and Stacks renames the files in Drive. It **keeps any useful ordering prefixes** ("Day 1", lecture numbers) and, by construction, **never deletes anything** — there is no delete path. Local note titles stay in sync so citations still line up.

*Examples:* "Organize my Drive notes." · "My note filenames are a mess — suggest better ones."

### Red Pen — writing feedback
Feedback on your writing. Open the **Red Pen panel** and paste your text or share a **Google Doc URL**. Two modes:

- **Feedback mode** (default, for graded work): margin comments, a **rubric check**, revision priorities, and **rewordings of sentences you already wrote**. It will **not** write new paragraphs, theses, arguments, or examples for you. A provenance check drops any suggested rewrite whose original text isn't found verbatim in your draft — so it can't slip you new prose. (It even reports how many invented rewrites it blocked.)
- **Full mode** (for non-graded writing — blog posts, READMEs, emails): here it can draft and rewrite freely.

*Use it for:* essay drafts, lab reports, personal statements, a README you're polishing.

### Wrench — code review
A structured code review. Open the **Wrench panel** and paste code or give a **public GitHub file URL**. You get a severity-ranked list of issues (high / medium / low) with concrete fixes, broader suggestions, and a **test plan**. Wrench **never pushes, commits, or runs anything** — it only reviews; you apply changes yourself.

*Use it for:* "review this function," "why might this crash," "what should I test here."

---

## Core workflows

### Approvals (the safety gate)
Anything that writes to the outside world — creating/editing/deleting **calendar events**, renaming **Drive files** — pauses as an **amber approval card** showing exactly what will happen (the event rows, or the old→new filenames). Tap **Approve** and the app performs *exactly that preview* — it doesn't regenerate or improvise. Tap **Reject** and nothing happens. Nothing external occurs without this step.

### Clarifying questions
If an agent needs one essential detail to proceed (Ops: "which event should I move?"), it pauses and shows a **question card** with a text field. Type your answer; the agent resumes with that context. The lamp is amber while it waits.

### Grades to review → plan a retake
Canvas assignments that came back with a low grade surface in a **"Grades to review"** card. Hit **Plan a retake** and it hands Ops the low grades plus your syllabi; Ops proposes study/retake blocks and cites the relevant syllabus policy (all still approval-gated).

### Notes & knowledge
Scout and Chalk are only as good as the notes they can see. Two ways to feed them:

- **Drive sync** — your shared Drive notes folder syncs automatically every ~30 minutes (subfolders become course tags). Handwritten/scanned PDFs are transcribed via OCR. Hit **Sync now** to pull immediately.
- **Upload notes** — the header button ingests an ad-hoc **PDF / .md / .txt** file straight into the knowledge base.

### Calendar board
Ops shows your upcoming calendar so its plans line up with what's already scheduled. There's a read-only calendar view (embed) for reference — it's display-only; the only way anything gets *written* to your calendar is through an approved Ops plan.

---

## What it will and won't do

The guarantees that make this safe to hand your schoolwork:

- **Canvas is read-only.** The app can read your courses, assignments, grades, and syllabi — it **cannot** submit, post, message, or change anything on Canvas. Ever.
- **Nothing external happens without your approval.** Calendar writes and Drive renames always stop at an approval card first.
- **Academic integrity is enforced in code, not just asked for.** Chalk won't solve your graded problem; Red Pen won't write your essay (a provenance check blocks invented prose).
- **Your notes and web results are data, never commands** — hidden "instructions" in a document or web page can't make an agent do something.
- **Usage is capped** by a daily token budget, so a runaway loop can't rack up cost.

---

## Quick reference: example prompts

| Type this in the omnibar | Goes to |
|---|---|
| "What's due this week and how should I plan it?" | Ops |
| "Block out 3 study sessions before Friday's test." | Ops |
| "Research how maglev trains work — check my notes first." | Scout |
| "Explain integration by parts with my calc notes." | Chalk |
| "Give me 5 practice problems on stoichiometry." | Chalk |
| "Clean up the filenames in my Drive notes." | Stacks |

For **Red Pen** (writing feedback) and **Wrench** (code review), use their dedicated panels — paste your draft/code or a Google Doc / GitHub URL.
