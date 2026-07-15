import type { ReviewResult, Ticket } from "../types";

export function isReviewResult(t: Ticket): boolean {
  const r = t.result as ReviewResult | null;
  return !!r && (Array.isArray(r.issues) || Array.isArray(r.test_plan));
}

const SEV: Record<string, string> = {
  high: "text-red-700 bg-red-50 border-red-300",
  medium: "text-amber-700 bg-amber-50 border-amber-300",
  low: "text-slate-600 bg-slate-50 border-slate-200",
};

export function WrenchResult({ result }: { result: ReviewResult }) {
  if (result.message) return <p className="text-sm text-slate-600">{result.message}</p>;
  const issues = [...(result.issues ?? [])].sort(
    (a, b) =>
      ["high", "medium", "low"].indexOf(a.severity ?? "low") -
      ["high", "medium", "low"].indexOf(b.severity ?? "low"),
  );
  return (
    <div className="space-y-3 text-xs">
      {result.summary && <p className="text-sm text-slate-700">{result.summary}</p>}

      {issues.length > 0 && (
        <div>
          <h4 className="mb-1 font-semibold uppercase tracking-wide text-slate-500">
            Issues ({issues.length})
          </h4>
          <ul className="space-y-1.5">
            {issues.map((it, i) => (
              <li key={i} className={`rounded border p-2 ${SEV[it.severity ?? "low"] ?? SEV.low}`}>
                <div className="flex items-center gap-2">
                  <span className="rounded bg-black/10 px-1.5 py-0.5 text-[10px] uppercase">
                    {it.severity}
                  </span>
                  <span className="font-medium text-slate-800">{it.title}</span>
                  {it.where ? <span className="text-slate-500">· {it.where}</span> : null}
                </div>
                {it.detail ? <p className="mt-1 text-slate-600">{it.detail}</p> : null}
                {it.fix ? (
                  <p className="mt-1 text-emerald-700">
                    <span className="text-slate-500">fix: </span>
                    {it.fix}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      )}

      {result.suggestions && result.suggestions.length > 0 && (
        <div>
          <h4 className="mb-1 font-semibold uppercase tracking-wide text-slate-500">Suggestions</h4>
          <ul className="list-disc space-y-0.5 pl-4 text-slate-600">
            {result.suggestions.map((s, i) => <li key={i}>{s}</li>)}
          </ul>
        </div>
      )}

      {result.test_plan && result.test_plan.length > 0 && (
        <div>
          <h4 className="mb-1 font-semibold uppercase tracking-wide text-slate-500">Test plan</h4>
          <ul className="list-disc space-y-0.5 pl-4 text-slate-600">
            {result.test_plan.map((s, i) => <li key={i}>{s}</li>)}
          </ul>
        </div>
      )}

      <p className="text-[10px] text-slate-500">Wrench reviews and suggests — it never pushes or runs code.</p>
    </div>
  );
}
