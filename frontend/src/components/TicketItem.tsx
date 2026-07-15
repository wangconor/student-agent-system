import { useState } from "react";
import type { FeedbackResult, ReviewResult, Ticket } from "../types";
import { AGENTS } from "../agents";
import { requestOf, resultText, shortTime, statusBadge } from "../ticketView";
import { RedPenResult, isFeedbackResult } from "./RedPenResult";
import { WrenchResult, isReviewResult } from "./WrenchResult";

function agentName(key: string): string {
  return (AGENTS as Record<string, { name: string }>)[key]?.name ?? key;
}

export function TicketItem({ ticket }: { ticket: Ticket }) {
  const [open, setOpen] = useState(false);
  const badge = statusBadge(ticket.status);
  const feedback = isFeedbackResult(ticket);
  const review = isReviewResult(ticket);
  const body = feedback || review ? null : resultText(ticket);
  const hasDetail = feedback || review || Boolean(body) || Boolean(ticket.error);

  return (
    <div className="rounded-lg border border-[#ead6b5] bg-[#fffaf0] shadow-[0_6px_14px_rgba(78,55,31,0.06)]">
      <button
        onClick={() => hasDetail && setOpen((o) => !o)}
        className={`flex w-full items-start gap-2 p-3 text-left ${hasDetail ? "cursor-pointer" : "cursor-default"}`}
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#5f4325]">{agentName(ticket.assigned_to)}</span>
            <span className="text-[11px] text-[#9a8063]">{ticket.intent}</span>
          </div>
          <p className="mt-0.5 truncate text-sm text-[#211711]">{requestOf(ticket)}</p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${badge.className}`}>
            {badge.label}
          </span>
          <span className="text-[10px] text-[#9a8063]">{shortTime(ticket.created_at)}</span>
        </div>
      </button>

      {open && hasDetail && (
        <div className="border-t border-[#ead6b5] p-3">
          {ticket.error && (
            <p className="mb-2 rounded bg-[#f8ded7] p-2 text-xs text-[#9f3a21]">{ticket.error}</p>
          )}
          {feedback && <RedPenResult result={ticket.result as FeedbackResult} />}
          {review && <WrenchResult result={ticket.result as ReviewResult} />}
          {body && (
            <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words font-sans text-xs leading-relaxed text-[#6f553a]">
              {body}
            </pre>
          )}
        </div>
      )}
    </div>
  );
}
