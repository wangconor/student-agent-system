import type { AgentKey } from "./types";

export interface AgentMeta {
  name: string;
  role: string;
  prop: string; // the desk's diorama prop, per docs/design.md §5
  built: boolean; // false = planned for v1 (Red Pen / Wrench / Stacks)
  // Placement on the 3×3 room floorplan (docs/design.md §5).
  col: 1 | 2 | 3;
  row: 1 | 2 | 3;
}

export const AGENTS: Record<AgentKey, AgentMeta> = {
  stacks: { name: "Stacks", role: "Archivist", prop: "server rack + filing cabinets", built: true, col: 1, row: 1 },
  ops: { name: "Ops", role: "Planner", prop: "wall calendar + whiteboard", built: true, col: 3, row: 1 },
  scout: { name: "Scout", role: "Researcher", prop: "bookshelf + globe", built: true, col: 1, row: 2 },
  dispatch: { name: "Dispatch", role: "Orchestrator", prop: "round table + inbox tray", built: true, col: 2, row: 2 },
  chalk: { name: "Chalk", role: "Tutor", prop: "chalkboard + desk", built: true, col: 3, row: 2 },
  redpen: { name: "Red Pen", role: "Writing feedback", prop: "typewriter + pinboard", built: true, col: 1, row: 3 },
  wrench: { name: "Wrench", role: "Builder", prop: "workbench + 3D printer", built: true, col: 3, row: 3 },
};

export const AGENT_ORDER: AgentKey[] = [
  "stacks",
  "ops",
  "scout",
  "dispatch",
  "chalk",
  "redpen",
  "wrench",
];
