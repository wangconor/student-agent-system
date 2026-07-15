import { create } from "zustand";
import { api } from "./api";
import type { AgentKey, AttentionItem, CalEvent, ChatTurn, Lamps, Ticket } from "./types";

const IDLE_LAMPS: Lamps = {
  dispatch: "idle",
  ops: "idle",
  scout: "idle",
  chalk: "idle",
  redpen: "idle",
  wrench: "idle",
  stacks: "idle",
};

interface State {
  lamps: Lamps;
  tickets: Ticket[];
  attention: AttentionItem[];
  calendar: CalEvent[];
  calendarOpen: boolean;
  resetSignal: number;
  selected: AgentKey | null;
  connected: boolean;
  sending: boolean;
  notice: string | null;
  chatHistory: ChatTurn[];
  syncing: null | "canvas" | "drive";
  syncResult: string | null;

  refresh: () => Promise<void>;
  select: (a: AgentKey | null) => void;
  setCalendarOpen: (open: boolean) => void;
  resetView: () => void;
  send: (msg: string) => Promise<void>;
  planRetake: (item: AttentionItem) => Promise<void>;
  decide: (id: string, decision: "approve" | "reject") => Promise<void>;
  answer: (id: string, text: string) => Promise<void>;
  sync: (which: "canvas" | "drive") => Promise<void>;
  setNotice: (n: string | null) => void;
}

export const useStore = create<State>((set, get) => ({
  lamps: IDLE_LAMPS,
  tickets: [],
  attention: [],
  calendar: [],
  calendarOpen: false,
  resetSignal: 0,
  selected: null,
  connected: false,
  sending: false,
  notice: null,
  chatHistory: [],
  syncing: null,
  syncResult: null,

  refresh: async () => {
    try {
      const [lamps, tickets, attention, calendar] = await Promise.all([
        api.status(),
        api.tickets(),
        api.attention().catch(() => [] as AttentionItem[]), // Canvas optional
        api.calendar().catch(() => [] as CalEvent[]), // Google Calendar optional
      ]);
      set({ lamps, tickets, attention, calendar, connected: true });
    } catch {
      // Backend not reachable — dim the room rather than crash the poll loop.
      set({ connected: false });
    }
  },

  select: (a) => set({ selected: a }),

  setCalendarOpen: (open) => set({ calendarOpen: open }),

  resetView: () => set((s) => ({ resetSignal: s.resetSignal + 1 })),

  send: async (msg) => {
    set({ sending: true, notice: null });
    const history = get().chatHistory;
    try {
      const res = await api.chat(msg, history);
      if (res.clarify) {
        // Keep the thread so the user's answer to this question has context.
        const thread: ChatTurn[] = [
          ...history,
          { role: "user", content: msg },
          { role: "assistant", content: res.clarify },
        ];
        set({ notice: `Dispatch asks: ${res.clarify}`, chatHistory: thread.slice(-8) });
      } else {
        // Ask resolved into tickets (or nothing) — reset the thread for the next ask.
        if (res.tickets.length) {
          const who = res.tickets.map((t) => t.assigned_to).join(", ");
          set({ notice: `Dispatched ${res.tickets.length} ticket(s) → ${who}.`, chatHistory: [] });
        } else {
          set({ notice: "Dispatch produced no tickets.", chatHistory: [] });
        }
      }
      await get().refresh();
    } catch (e) {
      set({ notice: `Error: ${(e as Error).message}` });
    } finally {
      set({ sending: false });
    }
  },

  planRetake: async (item) => {
    const msg =
      `I scored ${item.score}/${item.points_possible} (${item.pct}%) on "${item.name}"` +
      `${item.course ? ` in ${item.course}` : ""}. Help me plan a retake or redo: check the ` +
      `course syllabus for the retake/resubmission policy, and if one applies, block study time ` +
      `and a retake session on my calendar.`;
    await get().send(msg);
  },

  decide: async (id, decision) => {
    try {
      await api.approve(id, decision);
      await get().refresh();
    } catch (e) {
      set({ notice: `Approval failed: ${(e as Error).message}` });
    }
  },

  answer: async (id, text) => {
    try {
      await api.answer(id, text);
      await get().refresh();
    } catch (e) {
      set({ notice: `Answer failed: ${(e as Error).message}` });
    }
  },

  sync: async (which) => {
    set({ syncing: which, syncResult: null });
    try {
      const res = which === "canvas" ? await api.syncCanvas() : await api.syncDrive();
      const summary = Object.entries(res)
        .map(([k, v]) => `${k}: ${v}`)
        .join(", ");
      set({ syncResult: `${which} ✓ ${summary}` });
      await get().refresh();
    } catch (e) {
      set({ syncResult: `${which} failed — ${(e as Error).message}` });
    } finally {
      set({ syncing: null });
    }
  },

  setNotice: (n) => set({ notice: n }),
}));
