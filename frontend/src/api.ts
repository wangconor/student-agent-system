import type { AttentionItem, CalEvent, ChatResponse, ChatTurn, Lamps, Ticket } from "./types";

const BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? "http://localhost:8000";

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { "content-type": "application/json" },
    ...init,
  });
  if (!res.ok) {
    let detail = "";
    try {
      detail = JSON.stringify(await res.json());
    } catch {
      /* body was not JSON */
    }
    throw new Error(`${res.status} ${res.statusText}${detail ? ` — ${detail}` : ""}`);
  }
  return (await res.json()) as T;
}

export const api = {
  status: () => req<Lamps>("/agents/status"),
  tickets: () => req<Ticket[]>("/tickets"),
  attention: () => req<AttentionItem[]>("/canvas/attention"),
  calendar: () => req<CalEvent[]>("/calendar/events"),
  calendarEmbed: (tz?: string) =>
    req<{ url: string | null }>(`/calendar/embed${tz ? `?tz=${encodeURIComponent(tz)}` : ""}`),
  chat: (message: string, history: ChatTurn[] = []) =>
    req<ChatResponse>("/chat", { method: "POST", body: JSON.stringify({ message, history }) }),
  approve: (id: string, decision: "approve" | "reject") =>
    req<Ticket>(`/tickets/${id}/approval`, {
      method: "POST",
      body: JSON.stringify({ decision }),
    }),
  answer: (id: string, answer: string) =>
    req<Ticket>(`/tickets/${id}/input`, { method: "POST", body: JSON.stringify({ answer }) }),
  syncCanvas: () => req<Record<string, number>>("/sync/canvas", { method: "POST" }),
  syncDrive: () => req<Record<string, number>>("/sync/drive", { method: "POST" }),
  feedback: (body: { draft?: string; gdoc_url?: string; assignment?: string; mode?: string }) =>
    req<Ticket>("/feedback", { method: "POST", body: JSON.stringify(body) }),
  review: (body: { code?: string; github_url?: string; language?: string; context?: string }) =>
    req<Ticket>("/review", { method: "POST", body: JSON.stringify(body) }),
  upload: async (file: File, courseTag?: string) => {
    // multipart — let the browser set the Content-Type boundary, so don't use req()
    const fd = new FormData();
    fd.append("file", file);
    if (courseTag) fd.append("course_tag", courseTag);
    const res = await fetch(`${BASE}/upload`, { method: "POST", body: fd });
    if (!res.ok) {
      let detail = "";
      try {
        detail = JSON.stringify(await res.json());
      } catch {
        /* body was not JSON */
      }
      throw new Error(`${res.status} ${res.statusText}${detail ? ` — ${detail}` : ""}`);
    }
    return (await res.json()) as { doc_id: string; title: string; chunks: number; chars: number };
  },
};

export { BASE as API_BASE };
