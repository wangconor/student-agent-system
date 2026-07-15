import { Suspense, lazy, useEffect, useState } from "react";
import { useStore } from "./store";
import { Floorplan } from "./components/Floorplan";
import { SidePanel } from "./components/SidePanel";
import { Omnibar } from "./components/Omnibar";
import { CalendarModal } from "./components/CalendarModal";

// three.js is heavy — only load the 3D room when the user opens it.
const Room3D = lazy(() => import("./components/Room3D"));

const POLL_MS = 3000;

export default function App() {
  const lamps = useStore((s) => s.lamps);
  const tickets = useStore((s) => s.tickets);
  const selected = useStore((s) => s.selected);
  const connected = useStore((s) => s.connected);
  const select = useStore((s) => s.select);
  const refresh = useStore((s) => s.refresh);
  const [view, setView] = useState<"2d" | "3d">("3d");

  // Poll agent status + tickets every 3s (docs/design.md §5).
  useEffect(() => {
    refresh();
    const id = setInterval(refresh, POLL_MS);
    return () => clearInterval(id);
  }, [refresh]);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#e7edf2] text-[#211711]">
      {/* The office fills the whole viewport; chrome floats over it. z-0 gives it its
          own stacking context so the in-scene overlays never cover the chrome/modal. */}
      <div className="absolute inset-0 z-0">
        {view === "3d" ? (
          <Suspense
            fallback={
              <div className="flex h-full items-center justify-center text-sm text-[#9a8063]">
                Loading the room…
              </div>
            }
          >
            <Room3D />
          </Suspense>
        ) : (
          <div className="h-full overflow-y-auto px-4 pb-28 pt-20 lg:pr-[432px]">
            <Floorplan lamps={lamps} tickets={tickets} selected={selected} onSelect={select} />
          </div>
        )}
      </div>

      {/* Floating top chrome — status + view toggle + tools, no separate bar. */}
      <header className="pointer-events-none absolute inset-x-0 top-0 z-30 flex flex-wrap items-start justify-between gap-3 p-4">
        <div className="pointer-events-auto flex items-center gap-3 rounded-xl border border-[#e8cfaa] bg-[#fffaf0]/90 px-4 py-2 shadow-[0_12px_28px_rgba(78,55,31,0.14)] backdrop-blur-md">
          <h1 className="text-sm font-bold tracking-tight text-[#211711]">Student Command Center</h1>
          <span
            className={`flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-bold ${
              connected ? "bg-[#e3f1eb] text-[#2f7f70]" : "bg-[#f8ded7] text-[#b13d25]"
            }`}
          >
            <span
              className={`inline-block h-1.5 w-1.5 rounded-full ${
                connected ? "bg-[#2f7f70]" : "bg-[#c95632]"
              }`}
            />
            {connected ? "connected" : "API offline"}
          </span>
        </div>
        <div className="pointer-events-auto flex items-center gap-2 rounded-xl border border-[#e8cfaa] bg-[#fffaf0]/90 p-1.5 shadow-[0_12px_28px_rgba(78,55,31,0.14)] backdrop-blur-md">
          <div className="flex rounded-md bg-[#f5ead8] p-0.5 text-xs">
            {(["2d", "3d"] as const).map((v) => (
              <button
                key={v}
                onClick={() => setView(v)}
                className={`rounded px-2.5 py-1 font-medium uppercase transition ${
                  view === v ? "bg-[#fffaf0] text-[#211711] shadow-sm" : "text-[#9a8063] hover:text-[#211711]"
                }`}
              >
                {v === "2d" ? "2D" : "3D"}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* 2D fallback keeps its panel (approvals, forms, grades) as a floating drawer. */}
      {view === "2d" && (
        <aside className="pointer-events-auto absolute bottom-24 right-4 top-20 z-20 hidden w-[400px] overflow-hidden rounded-2xl border border-[#e8cfaa] bg-[#fffaf0]/90 p-4 shadow-[0_24px_60px_rgba(78,55,31,0.18)] backdrop-blur-md lg:block">
          <SidePanel tickets={tickets} selected={selected} onClear={() => select(null)} />
        </aside>
      )}

      {/* Floating omnibar. */}
      <div className="absolute inset-x-0 bottom-0 z-30">
        <Omnibar />
      </div>

      <CalendarModal />
    </div>
  );
}
