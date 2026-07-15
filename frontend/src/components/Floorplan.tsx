import type { AgentKey, Lamps, Ticket } from "../types";
import { AGENT_ORDER } from "../agents";
import { AgentCard } from "./AgentCard";

interface Props {
  lamps: Lamps;
  tickets: Ticket[];
  selected: AgentKey | null;
  onSelect: (a: AgentKey) => void;
}

// The room's floorplan (docs/design.md §5): specialists ring the walls,
// Dispatch sits physically central. Empty middle cells are the window (top)
// and the door / notification shelf (bottom).
export function Floorplan({ lamps, tickets, selected, onSelect }: Props) {
  return (
    <div className="relative rounded-2xl border border-[#e8cfaa] bg-[#fffaf0]/80 p-4 shadow-[0_14px_34px_rgba(78,55,31,0.12)] backdrop-blur-sm">
      <div className="mb-3 flex items-center gap-2 text-xs uppercase tracking-[0.24em] text-[#9a8063]">
        <span>The Room</span>
        <span className="h-px flex-1 bg-[#ead6b5]" />
      </div>

      <div className="grid grid-cols-3 grid-rows-3 gap-3">
        {AGENT_ORDER.map((key) => (
          <AgentCard
            key={key}
            agentKey={key}
            lamps={lamps}
            tickets={tickets}
            selected={selected === key}
            onSelect={onSelect}
          />
        ))}

        {/* window / day-night (top center) */}
        <div
          style={{ gridColumn: 2, gridRow: 1 }}
          className="flex items-center justify-center rounded-xl border border-dashed border-[#d7ae78] text-[11px] text-[#9a8063]"
        >
          window
        </div>
        {/* door / notification shelf (bottom center) */}
        <div
          style={{ gridColumn: 2, gridRow: 3 }}
          className="flex items-center justify-center rounded-xl border border-dashed border-[#d7ae78] text-[11px] text-[#9a8063]"
        >
          door · notification shelf
        </div>
      </div>
    </div>
  );
}
