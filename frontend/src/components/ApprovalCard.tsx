import { useState } from "react";
import type { Ticket } from "../types";
import { useStore } from "../store";
import { approvalPreview, requestOf, shortTime } from "../ticketView";

export function ApprovalCard({ ticket }: { ticket: Ticket }) {
  const decide = useStore((s) => s.decide);
  const [busy, setBusy] = useState<null | "approve" | "reject">(null);
  const preview = approvalPreview(ticket);

  const act = async (decision: "approve" | "reject") => {
    setBusy(decision);
    try {
      await decide(ticket.id, decision);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="rounded-lg border border-[#e3bd83] bg-[#fff4e2] p-3 shadow-[0_8px_20px_rgba(108,78,42,0.08)]">
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-bold uppercase tracking-[0.24em] text-[#a76a11]">
          Ops - approval
        </span>
        <span className="text-[10px] text-[#9a8063]">{shortTime(ticket.created_at)}</span>
      </div>

      <p className="mt-2 text-sm font-bold text-[#211711]">{preview?.summary ?? requestOf(ticket)}</p>

      {preview?.events && preview.events.length > 0 && (
        <ul className="mt-2 space-y-1">
          {preview.events.map((e, i) => (
            <li key={i} className="rounded bg-[#f5e6cf] px-2 py-1 text-xs text-[#5f4325]">
              <span className="font-medium">{e.title ?? "Event"}</span>
              {e.start && (
                <span className="text-[#9a8063]">
                  {" "}
                  - {shortTime(e.start)}
                  {e.end ? `-${shortTime(e.end)}` : ""}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}

      {preview?.event_updates && preview.event_updates.length > 0 && (
        <ul className="mt-2 space-y-1">
          {preview.event_updates.map((e, i) => (
            <li key={i} className="rounded bg-[#f5e6cf] px-2 py-1 text-xs text-[#5f4325]">
              <span className="text-[#9a8063]">edit: </span>
              <span className="font-medium">{e.title ?? "event"}</span>
              {e.start && (
                <span className="text-[#9a8063]">
                  {" "}
                  - {shortTime(e.start)}
                  {e.end ? `-${shortTime(e.end)}` : ""}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}

      {preview?.event_deletes && preview.event_deletes.length > 0 && (
        <ul className="mt-2 space-y-1">
          {preview.event_deletes.map((e, i) => (
            <li key={i} className="rounded bg-[#f8ded7] px-2 py-1 text-xs text-[#9f3a21]">
              <span className="text-[#c95632]">delete: </span>
              <span className="font-medium line-through">{e.title ?? "event"}</span>
            </li>
          ))}
        </ul>
      )}

      {preview?.renames && preview.renames.length > 0 && (
        <ul className="mt-2 space-y-1">
          {preview.renames.map((r, i) => (
            <li key={i} className="rounded bg-[#f5e6cf] px-2 py-1 text-xs">
              <span className="text-[#9a8063] line-through">{r.old_name}</span>
              <span className="text-[#5f4325]"> -&gt; {r.new_name}</span>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-3 flex gap-2">
        <button
          onClick={() => act("approve")}
          disabled={busy !== null}
          className="flex-1 rounded-md bg-[#2f7f70] px-3 py-2 text-sm font-bold text-white transition hover:bg-[#276b60] disabled:opacity-50"
        >
          {busy === "approve" ? "Approving..." : "Approve"}
        </button>
        <button
          onClick={() => act("reject")}
          disabled={busy !== null}
          className="flex-1 rounded-md border border-[#e3bd83] bg-[#fffaf0] px-3 py-2 text-sm font-bold text-[#6f553a] transition hover:bg-[#f7ead6] disabled:opacity-50"
        >
          {busy === "reject" ? "Rejecting..." : "Dismiss"}
        </button>
      </div>
    </div>
  );
}
