import type { FeedbackResult, Ticket } from "../types";

export function isFeedbackResult(t: Ticket): boolean {
  const r = t.result as FeedbackResult | null;
  // rewrites/rubric_check are redpen-specific (summary alone would collide with Wrench)
  return !!r && (Array.isArray(r.rewrites) || Array.isArray(r.rubric_check));
}

const STATUS_COLOR: Record<string, string> = {
  met: "text-emerald-600",
  partial: "text-amber-600",
  missing: "text-red-600",
};

export function RedPenResult({ result }: { result: FeedbackResult }) {
  if (result.message) {
    return <p className="text-sm text-slate-600">{result.message}</p>;
  }
  return (
    <div className="space-y-3 text-xs">
      {result.summary && <p className="text-sm text-slate-700">{result.summary}</p>}

      {result.priorities && result.priorities.length > 0 && (
        <div>
          <h4 className="mb-1 font-semibold uppercase tracking-wide text-slate-500">Revision priorities</h4>
          <ol className="list-decimal space-y-0.5 pl-4 text-slate-600">
            {result.priorities.map((p, i) => <li key={i}>{p}</li>)}
          </ol>
        </div>
      )}

      {result.rubric_check && result.rubric_check.length > 0 && (
        <div>
          <h4 className="mb-1 font-semibold uppercase tracking-wide text-slate-500">Rubric check</h4>
          <ul className="space-y-0.5 text-slate-600">
            {result.rubric_check.map((r, i) => (
              <li key={i}>
                <span className={STATUS_COLOR[r.status ?? ""] ?? "text-slate-500"}>[{r.status}]</span>{" "}
                <span className="text-slate-700">{r.criterion}</span>
                {r.note ? <span className="text-slate-500"> — {r.note}</span> : null}
              </li>
            ))}
          </ul>
        </div>
      )}

      {result.rewrites && result.rewrites.length > 0 && (
        <div>
          <h4 className="mb-1 font-semibold uppercase tracking-wide text-slate-500">
            Suggested rewordings (your sentence → suggestion)
          </h4>
          <ul className="space-y-1.5">
            {result.rewrites.map((rw, i) => (
              <li key={i} className="rounded bg-slate-100 p-2">
                <p className="text-red-600 line-through">{rw.original}</p>
                <p className="text-emerald-700">{rw.suggestion}</p>
              </li>
            ))}
          </ul>
        </div>
      )}

      {result.comments && result.comments.length > 0 && (
        <div>
          <h4 className="mb-1 font-semibold uppercase tracking-wide text-slate-500">Margin comments</h4>
          <ul className="space-y-1">
            {result.comments.map((c, i) => (
              <li key={i} className="border-l-2 border-slate-300 pl-2">
                {c.quote ? <span className="italic text-slate-500">“{c.quote}” </span> : null}
                <span className="text-slate-600">{c.note}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <p className="text-[10px] text-slate-500">
        Integrity: Red Pen only rewords sentences you wrote — it never drafts new content.
        {typeof result.blocked_rewrites === "number" && result.blocked_rewrites > 0
          ? ` (${result.blocked_rewrites} invented suggestion(s) blocked.)`
          : null}
      </p>
    </div>
  );
}
