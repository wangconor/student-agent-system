import { useStore } from "../store";

// Returned assignments scored below the threshold. The action still routes the
// same Ops request; this component only changes the visual treatment.
export function GradeAttention() {
  const attention = useStore((s) => s.attention);
  const planRetake = useStore((s) => s.planRetake);
  const sending = useStore((s) => s.sending);
  if (attention.length === 0) return null;

  return (
    <section>
      <h2 className="mb-2 text-[10px] font-bold uppercase tracking-[0.24em] text-[#b33a24]">
        Grades to review ({attention.length})
      </h2>
      <div className="space-y-2">
        {attention.map((a) => (
          <div key={a.id} className="rounded-lg border border-[#e3bd83] bg-[#fff4e2] p-3 shadow-[0_8px_20px_rgba(108,78,42,0.08)]">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-[#211711]">{a.name}</p>
                {a.course && <p className="text-[11px] text-[#9a8063]">{a.course}</p>}
              </div>
              <div className="flex flex-col items-end">
                <span className="whitespace-nowrap rounded bg-[#f8ded7] px-2 py-0.5 text-xs font-bold text-[#b33a24]">
                  {a.score}/{a.points_possible} - {a.pct}%
                </span>
                <span className="mt-0.5 text-[10px] text-[#9a8063]">retake if &lt;{a.threshold_pct}%</span>
              </div>
            </div>
            <button
              onClick={() => planRetake(a)}
              disabled={sending}
              className="mt-2 w-full rounded-md border border-[#d7ae78] bg-[#fffaf0] px-3 py-2 text-sm font-bold text-[#b33a24] transition hover:bg-[#f8ead5] disabled:opacity-50"
            >
              Plan a retake -&gt;
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}
