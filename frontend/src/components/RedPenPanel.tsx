import { useState } from "react";
import { api } from "../api";
import { useStore } from "../store";

// Red Pen input: paste a draft OR point at a Google Doc, pick graded vs non-graded,
// and submit → POST /feedback (creates a redpen ticket the worker runs).
// `embedded` drops the panel's own border/heading when it sits inside another card
// (e.g. the 3D speech bubble) so borders don't double up.
export function RedPenPanel({ embedded = false }: { embedded?: boolean }) {
  const setNotice = useStore((s) => s.setNotice);
  const refresh = useStore((s) => s.refresh);
  const [tab, setTab] = useState<"paste" | "gdoc">("paste");
  const [draft, setDraft] = useState("");
  const [gdoc, setGdoc] = useState("");
  const [assignment, setAssignment] = useState("");
  const [mode, setMode] = useState("feedback");
  const [busy, setBusy] = useState(false);

  const canSubmit = !busy && (tab === "paste" ? draft.trim().length > 0 : gdoc.trim().length > 0);

  const submit = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const body =
        tab === "paste"
          ? { draft, assignment, mode }
          : { gdoc_url: gdoc, assignment, mode };
      await api.feedback(body);
      setNotice("Red Pen is reviewing your draft — feedback will appear below.");
      setDraft("");
      setGdoc("");
      await refresh();
    } catch (e) {
      setNotice(`Feedback failed: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const tabBtn = (id: "paste" | "gdoc", label: string) => (
    <button
      onClick={() => setTab(id)}
      className={`rounded px-2 py-1 text-xs ${
        tab === id ? "bg-slate-200 text-slate-800" : "text-slate-500 hover:text-slate-700"
      }`}
    >
      {label}
    </button>
  );

  return (
    <section className={embedded ? "" : "rounded-lg border border-slate-200 bg-white p-3"}>
      {!embedded && (
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-widest text-slate-500">
          Red Pen — writing feedback
        </h3>
      )}

      <div className="mb-2 flex gap-1">
        {tabBtn("paste", "Paste text")}
        {tabBtn("gdoc", "Google Doc")}
      </div>

      {tab === "paste" ? (
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          rows={6}
          placeholder="Paste your essay or lab-report draft here…"
          className="w-full resize-y rounded border border-slate-300 bg-white p-2 text-sm text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
        />
      ) : (
        <input
          value={gdoc}
          onChange={(e) => setGdoc(e.target.value)}
          placeholder="https://docs.google.com/document/d/…  (share it with the service account)"
          className="w-full rounded border border-slate-300 bg-white p-2 text-sm text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
        />
      )}

      <input
        value={assignment}
        onChange={(e) => setAssignment(e.target.value)}
        placeholder="Assignment / rubric context (optional)"
        className="mt-2 w-full rounded border border-slate-300 bg-white p-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
      />

      <div className="mt-2 flex items-center justify-between gap-2">
        <select
          value={mode}
          onChange={(e) => setMode(e.target.value)}
          className="rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-800"
        >
          <option value="feedback">Graded (feedback only)</option>
          <option value="full">Non-graded (may draft)</option>
        </select>
        <button
          onClick={submit}
          disabled={!canSubmit}
          className="rounded-md bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white transition hover:bg-indigo-500 disabled:opacity-50"
        >
          {busy ? "Sending…" : "Get feedback"}
        </button>
      </div>

      <p className="mt-2 text-[10px] text-slate-500">
        On graded work Red Pen only rewords sentences you wrote — never drafts new content.
      </p>
    </section>
  );
}
