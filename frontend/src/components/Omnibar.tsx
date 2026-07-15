import { useEffect, useRef, useState } from "react";
import { useStore } from "../store";

export function Omnibar() {
  const send = useStore((s) => s.send);
  const sending = useStore((s) => s.sending);
  const notice = useStore((s) => s.notice);
  const setNotice = useStore((s) => s.setNotice);
  const [value, setValue] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  // Press "/" anywhere to focus the omnibar (docs/design.md section 5).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "/" && document.activeElement !== inputRef.current) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const msg = value.trim();
    if (!msg || sending) return;
    setValue("");
    await send(msg);
  };

  return (
    <div className="pointer-events-none px-4 pb-4">
      {notice && (
        <div className="pointer-events-auto mx-auto mb-2 flex max-w-xl items-start justify-between gap-3 rounded-xl border border-[#e8cfaa] bg-[#fffaf0] px-3 py-2 text-sm text-[#6f553a] shadow-[0_12px_28px_rgba(78,55,31,0.14)]">
          <span>{notice}</span>
          <button onClick={() => setNotice(null)} className="text-[#b99b72] hover:text-[#211711]">
            x
          </button>
        </div>
      )}
      <div className="mx-auto max-w-[640px] px-6 py-2">
        <form
          onSubmit={submit}
          className="pointer-events-auto mx-auto flex items-center gap-2 rounded-[16px] border border-[#ead6b5] bg-[#fffaf0] px-3 py-1.5 shadow-[0_14px_30px_rgba(78,55,31,0.18)]"
        >
          <span className="select-none text-lg leading-none text-[#c95632]">&gt;</span>
          <input
            ref={inputRef}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="Ask Dispatch to plan, research, or review your work..."
            className="flex-1 rounded-md border border-transparent bg-transparent px-2 py-0.5 text-sm text-[#211711] placeholder:text-[#aa967c] focus:outline-none"
          />
          <span className="hidden rounded-md border border-[#ead6b5] bg-[#f8edda] px-2 py-1 text-xs text-[#9a8063] sm:inline">
            /
          </span>
          <button
            type="submit"
            disabled={sending || !value.trim()}
            className="rounded-[11px] bg-[#c95632] px-3.5 py-1.5 text-sm font-bold text-white transition hover:bg-[#b44627] disabled:opacity-50"
          >
            {sending ? "..." : "Send"}
          </button>
        </form>
      </div>
    </div>
  );
}
