import type { Ticket, TicketStatus } from "./types";

// Human-readable, agent-shaped view of a ticket result.

export function requestOf(t: Ticket): string {
  return (t.payload?.request as string | undefined) ?? t.intent;
}

/** Best display text for a finished ticket, whichever field the agent emitted. */
export function resultText(t: Ticket): string | null {
  const r = t.result;
  if (!r) return null;
  if (typeof r.message === "string" && r.message.trim()) return r.message as string;
  for (const key of ["plan_markdown", "brief_markdown", "answer_markdown"] as const) {
    const v = r[key];
    if (typeof v === "string" && v.trim()) return v;
  }
  if ("preview" in r) return null; // rendered by the approval card instead
  return JSON.stringify(r, null, 2);
}

export interface ApprovalPreview {
  summary?: string;
  events?: Array<{ title?: string; start?: string; end?: string }>;
  event_updates?: Array<{ id?: string; title?: string; start?: string; end?: string }>;
  event_deletes?: Array<{ id?: string; title?: string }>;
  renames?: Array<{ old_name?: string; new_name?: string }>;
  plan_markdown?: string;
}

export function questionOf(t: Ticket): string | null {
  const r = t.result as { question?: string } | null;
  return r && typeof r.question === "string" ? r.question : null;
}

export function approvalPreview(t: Ticket): ApprovalPreview | null {
  const p = t.result?.preview;
  return p && typeof p === "object" ? (p as ApprovalPreview) : null;
}

const STATUS_LABEL: Record<TicketStatus, string> = {
  queued: "Queued",
  running: "Running",
  needs_approval: "Needs approval",
  needs_input: "Needs answer",
  blocked: "Blocked",
  rejected: "Rejected",
  done: "Done",
  failed: "Failed",
};

const STATUS_CLASS: Record<TicketStatus, string> = {
  queued: "text-slate-600 bg-slate-100",
  running: "text-sky-700 bg-sky-100",
  needs_approval: "text-amber-700 bg-amber-100",
  needs_input: "text-amber-700 bg-amber-100",
  blocked: "text-red-700 bg-red-100",
  rejected: "text-slate-600 bg-slate-100",
  done: "text-emerald-700 bg-emerald-100",
  failed: "text-red-700 bg-red-100",
};

export function statusBadge(status: TicketStatus): { label: string; className: string } {
  return { label: STATUS_LABEL[status] ?? status, className: STATUS_CLASS[status] ?? "text-slate-600 bg-slate-100" };
}

export function shortTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}
