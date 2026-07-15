import type { AgentKey, Ticket } from "../types";
import { AGENTS } from "../agents";
import { ApprovalCard } from "./ApprovalCard";
import { GradeAttention } from "./GradeAttention";
import { InputCard } from "./InputCard";
import { RedPenPanel } from "./RedPenPanel";
import { WrenchPanel } from "./WrenchPanel";
import { TicketItem } from "./TicketItem";

interface Props {
  tickets: Ticket[];
  selected: AgentKey | null;
  onClear: () => void;
}

export function SidePanel({ tickets, selected, onClear }: Props) {
  const approvals = tickets.filter((t) => t.status === "needs_approval");
  const questions = tickets.filter((t) => t.status === "needs_input");
  const listed = selected ? tickets.filter((t) => t.assigned_to === selected) : tickets;
  const heading = selected ? `${AGENTS[selected].name} — tickets` : "Recent tickets";

  return (
    <aside className="flex h-full min-h-0 flex-col gap-4">
      <GradeAttention />

      {approvals.length > 0 && (
        <section>
          <h2 className="mb-2 text-[10px] font-bold uppercase tracking-[0.24em] text-[#a76a11]">
            Approvals ({approvals.length})
          </h2>
          <div className="space-y-2">
            {approvals.map((t) => (
              <ApprovalCard key={t.id} ticket={t} />
            ))}
          </div>
        </section>
      )}

      {questions.length > 0 && (
        <section>
          <h2 className="mb-2 text-[10px] font-bold uppercase tracking-[0.24em] text-[#2f7f70]">
            Questions ({questions.length})
          </h2>
          <div className="space-y-2">
            {questions.map((t) => (
              <InputCard key={t.id} ticket={t} />
            ))}
          </div>
        </section>
      )}

      {selected === "redpen" && <RedPenPanel />}
      {selected === "wrench" && <WrenchPanel />}

      <section className="flex min-h-0 flex-1 flex-col">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-[10px] font-bold uppercase tracking-[0.24em] text-[#9a8063]">{heading}</h2>
          {selected && (
            <button onClick={onClear} className="text-[11px] font-bold text-[#c95632] hover:text-[#9f3a21]">
              show all
            </button>
          )}
        </div>

        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
          {listed.length === 0 ? (
            <p className="rounded-lg border border-dashed border-[#d7ae78] p-4 text-center text-sm text-[#9a8063]">
              No tickets yet. Ask something in the omnibar below.
            </p>
          ) : (
            listed.map((t) => <TicketItem key={t.id} ticket={t} />)
          )}
        </div>
      </section>
    </aside>
  );
}
