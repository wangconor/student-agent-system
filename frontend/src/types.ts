// Shapes mirror the FastAPI backend (app/main.py, app/tickets.py).

export type LampColor = "idle" | "blue" | "amber" | "red";

export type AgentKey =
  | "dispatch"
  | "ops"
  | "scout"
  | "chalk"
  | "redpen"
  | "wrench"
  | "stacks";

export type Lamps = Record<AgentKey, LampColor>;

export type TicketStatus =
  | "queued"
  | "running"
  | "needs_approval"
  | "needs_input"
  | "blocked"
  | "rejected"
  | "done"
  | "failed";

export interface Ticket {
  id: string;
  parent_id: string | null;
  intent: string;
  created_by: string;
  assigned_to: string;
  payload: Record<string, unknown> & { request?: string };
  status: TicketStatus;
  result: Record<string, unknown> | null;
  error: string | null;
  attempts: number;
  approvals: Array<{ decision?: string; at?: string }>;
  created_at: string;
  updated_at: string;
}

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

export interface AttentionItem {
  id: number;
  name: string;
  course: string | null;
  score: number;
  points_possible: number;
  grade: string | null;
  pct: number;
  threshold_pct: number;
  html_url: string | null;
}

export interface CalEvent {
  id: string;
  title: string;
  start: string | null;
  end: string | null;
}

export interface ChatResponse {
  clarify: string | null;
  tickets: Ticket[];
}

export interface ReviewResult {
  summary?: string;
  issues?: Array<{ severity?: string; title?: string; detail?: string; where?: string; fix?: string }>;
  suggestions?: string[];
  test_plan?: string[];
  message?: string;
}

export interface FeedbackResult {
  summary?: string;
  comments?: Array<{ quote?: string; note?: string }>;
  rubric_check?: Array<{ criterion?: string; status?: string; note?: string }>;
  priorities?: string[];
  rewrites?: Array<{ original?: string; suggestion?: string }>;
  mode?: string;
  blocked_rewrites?: number;
  message?: string;
}
