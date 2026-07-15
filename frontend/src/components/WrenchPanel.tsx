import { useState } from "react";
import { api } from "../api";
import { useStore } from "../store";

// Wrench input: paste code OR point at a public GitHub file, add language/context,
// submit → POST /review (creates a wrench ticket the worker runs).
// `embedded` drops the panel's own border/heading when it sits inside another card
// (e.g. the 3D speech bubble) so borders don't double up.
export function WrenchPanel({ embedded = false }: { embedded?: boolean }) {
  const setNotice = useStore((s) => s.setNotice);
  const refresh = useStore((s) => s.refresh);
  const [tab, setTab] = useState<"paste" | "github">("paste");
  const [code, setCode] = useState("");
  const [url, setUrl] = useState("");
  const [language, setLanguage] = useState("");
  const [context, setContext] = useState("");
  const [busy, setBusy] = useState(false);

  const canSubmit = !busy && (tab === "paste" ? code.trim().length > 0 : url.trim().length > 0);

  const submit = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const body =
        tab === "paste"
          ? { code, language, context }
          : { github_url: url, language, context };
      await api.review(body);
      setNotice("Wrench is reviewing your code — the review will appear below.");
      setCode("");
      setUrl("");
      await refresh();
    } catch (e) {
      setNotice(`Review failed: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const tabBtn = (id: "paste" | "github", label: string) => (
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
          Wrench — code review
        </h3>
      )}

      <div className="mb-2 flex gap-1">
        {tabBtn("paste", "Paste code")}
        {tabBtn("github", "GitHub URL")}
      </div>

      {tab === "paste" ? (
        <textarea
          value={code}
          onChange={(e) => setCode(e.target.value)}
          rows={6}
          spellCheck={false}
          placeholder="Paste the code you want reviewed…"
          className="w-full resize-y rounded border border-slate-300 bg-white p-2 font-mono text-xs text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
        />
      ) : (
        <input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://github.com/user/repo/blob/main/file.py  (public)"
          className="w-full rounded border border-slate-300 bg-white p-2 text-sm text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
        />
      )}

      <div className="mt-2 flex gap-2">
        <input
          value={language}
          onChange={(e) => setLanguage(e.target.value)}
          placeholder="Language (optional)"
          className="w-32 rounded border border-slate-300 bg-white p-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
        />
        <input
          value={context}
          onChange={(e) => setContext(e.target.value)}
          placeholder="What it does (optional)"
          className="flex-1 rounded border border-slate-300 bg-white p-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
        />
      </div>

      <div className="mt-2 flex items-center justify-between">
        <p className="text-[10px] text-slate-500">Wrench never pushes or runs your code.</p>
        <button
          onClick={submit}
          disabled={!canSubmit}
          className="rounded-md bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white transition hover:bg-indigo-500 disabled:opacity-50"
        >
          {busy ? "Sending…" : "Review code"}
        </button>
      </div>
    </section>
  );
}
