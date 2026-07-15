import { useEffect, useState } from "react";
import { api } from "../api";
import { useStore } from "../store";

// Opened by clicking the Ops calendar board in the 3D room. Shows the real Google
// Calendar embedded in an iframe (read-only view — the app never writes here).
export function CalendarModal() {
  const open = useStore((s) => s.calendarOpen);
  const close = useStore((s) => s.setCalendarOpen);
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setLoading(true);
    setErr(null);
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    api
      .calendarEmbed(tz)
      .then((r) => alive && setUrl(r.url))
      .catch((e) => alive && setErr((e as Error).message))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, close]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm"
      onClick={() => close(false)}
    >
      <div
        className="flex h-[82vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
            <h2 className="text-sm font-semibold text-slate-800">Ops · Google Calendar</h2>
          </div>
          <button
            onClick={() => close(false)}
            className="rounded-md px-2 py-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            title="Close (Esc)"
          >
            ✕
          </button>
        </div>
        <div className="relative flex-1 bg-white">
          {loading && (
            <div className="absolute inset-0 flex items-center justify-center text-sm text-slate-500">
              Loading calendar…
            </div>
          )}
          {err && (
            <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-red-500">
              Couldn't load the calendar: {err}
            </div>
          )}
          {!loading && !err && url && (
            <iframe title="Google Calendar" src={url} className="h-full w-full border-0" />
          )}
          {!loading && !err && !url && (
            <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-slate-500">
              Google Calendar isn't configured (set GOOGLE_CALENDAR_ID in .env).
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
