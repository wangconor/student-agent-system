import type { AgentKey, Lamps, Ticket } from "../types";
import { AGENTS } from "../agents";
import { Lamp, lampLabel } from "./Lamp";

interface Props {
  agentKey: AgentKey;
  lamps: Lamps;
  tickets: Ticket[];
  selected: boolean;
  onSelect: (a: AgentKey) => void;
}

export function AgentCard({ agentKey, lamps, tickets, selected, onSelect }: Props) {
  const meta = AGENTS[agentKey];
  const color = lamps[agentKey] ?? "idle";
  const active = tickets.filter(
    (t) =>
      t.assigned_to === agentKey &&
      !["done", "failed", "rejected", "blocked"].includes(t.status),
  ).length;
  const isDispatch = agentKey === "dispatch";

  return (
    <button
      onClick={() => onSelect(agentKey)}
      style={{ gridColumn: meta.col, gridRow: meta.row }}
      className={[
        "group relative flex flex-col gap-1 rounded-xl border p-3 text-left transition",
        "focus:outline-none focus:ring-2 focus:ring-[#d6b66f]/70",
        isDispatch
          ? "border-[#d6b66f] bg-[#fff4e2] hover:bg-[#f8ead5]"
          : "border-[#ead6b5] bg-[#fffaf0] hover:bg-[#f8ead5]",
        selected ? "ring-2 ring-[#c95632]" : "",
        !meta.built ? "opacity-60" : "",
      ].join(" ")}
    >
      <div className="flex items-center justify-between">
        <span className={`text-sm font-bold uppercase tracking-[0.12em] ${isDispatch ? "text-[#211711]" : "text-[#211711]"}`}>
          {meta.name}
        </span>
        <Lamp color={color} />
      </div>
      <span className="text-xs text-[#6f553a]">{meta.role}</span>
      <span className="text-[11px] text-[#9a8063]">{meta.prop}</span>

      <div className="mt-1 flex items-center gap-2 text-[11px]">
        <span className="text-[#9a8063]">{lampLabel(color)}</span>
        {active > 0 && (
          <span className="rounded-full bg-[#eef7f3] px-1.5 py-0.5 text-[#2f7f70]">
            {active} active
          </span>
        )}
        {!meta.built && (
          <span className="rounded-full bg-[#f5ead8] px-1.5 py-0.5 text-[#9a8063]">v1</span>
        )}
      </div>
    </button>
  );
}
