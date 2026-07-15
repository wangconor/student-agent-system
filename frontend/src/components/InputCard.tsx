import { useState } from "react";
import type { Ticket } from "../types";
import { AGENTS } from "../agents";
import { useStore } from "../store";
import { questionOf, shortTime } from "../ticketView";

function agentName(key: string): string {
  return (AGENTS as Record<string, { name: string }>)[key]?.name ?? key;
}

// Shown for a needs_input ticket: an agent's question + a place to answer.
// Submitting re-queues the ticket with the reply so the agent can continue.
export function InputCard({ ticket }: { ticket: Ticket }) {
  const answer = useStore((s) => s.answer);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const question = questionOf(ticket);

  const submit = async () => {
    const t = text.trim();
    if (!t || busy) return;
    setBusy(true);
    try {
      await answer(ticket.id, t);
      setText("");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-lg border border-[#b7d2c9] bg-[#eef7f3] p-3 shadow-[0_8px_20px_rgba(47,127,112,0.08)]">
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-bold uppercase tracking-[0.24em] text-[#2f7f70]">
          {agentName(ticket.assigned_to)} needs you
        </span>
        <span className="text-[10px] text-[#78978f]">{shortTime(ticket.created_at)}</span>
      </div>
      <p className="mt-2 text-sm font-bold text-[#17342f]">{question ?? "Please provide more detail."}</p>
      <div className="mt-2 flex gap-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && submit()}
          placeholder="Your answer..."
          className="flex-1 rounded-md border border-[#b7d2c9] bg-[#fffaf0] px-2 py-1.5 text-sm text-[#211711] placeholder:text-[#9a8063] focus:border-[#2f7f70] focus:outline-none"
        />
        <button
          onClick={submit}
          disabled={busy || !text.trim()}
          className="rounded-md bg-[#2f7f70] px-3 py-1.5 text-sm font-bold text-white transition hover:bg-[#276b60] disabled:opacity-50"
        >
          {busy ? "Sending..." : "Answer"}
        </button>
      </div>
    </div>
  );
}
