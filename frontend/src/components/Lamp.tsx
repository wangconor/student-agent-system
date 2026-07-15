import type { LampColor } from "../types";

// Status language from docs/design.md §5:
// gray = idle, blue pulsing = working, amber = needs approval, red = blocked.
const STYLE: Record<LampColor, { dot: string; glow: string; pulse: boolean; label: string }> = {
  idle: { dot: "bg-slate-500", glow: "", pulse: false, label: "idle" },
  blue: { dot: "bg-sky-400", glow: "shadow-[0_0_12px_2px_rgba(56,189,248,0.75)]", pulse: true, label: "working" },
  amber: { dot: "bg-amber-400", glow: "shadow-[0_0_12px_2px_rgba(251,191,36,0.8)]", pulse: true, label: "needs approval" },
  red: { dot: "bg-red-500", glow: "shadow-[0_0_12px_2px_rgba(239,68,68,0.8)]", pulse: false, label: "blocked" },
};

export function Lamp({ color, size = 12 }: { color: LampColor; size?: number }) {
  const s = STYLE[color];
  return (
    <span
      title={s.label}
      className={`inline-block rounded-full ${s.dot} ${s.glow} ${s.pulse ? "animate-lamp-pulse" : ""}`}
      style={{ width: size, height: size }}
    />
  );
}

export function lampLabel(color: LampColor): string {
  return STYLE[color].label;
}
