import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { api } from "../api";
import { Close, Shield } from "./Icons";

const reasons: [string, string][] = [
  ["HARASSMENT", "Rude, threatening or harassing"],
  ["INAPPROPRIATE", "Sexual or inappropriate content"],
  ["FAKE_PROFILE", "Fake profile or not their photos"],
  ["UNDERAGE", "Might be under 18"],
  ["SPAM", "Spam, scam or selling something"],
  ["OTHER", "Something else"],
];

type Props = {
  userId: string;
  name: string;
  roundId?: string;
  matchId?: string;
  /** Called after a block or report goes through. */
  onDone?: (what: "blocked" | "reported") => void;
  className?: string;
};

/** "Report or block" button and its dialog. Reporting also blocks. */
export function SafetyButton({ userId, name, roundId, matchId, onDone, className }: Props) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"menu" | "report" | "block">("menu");
  const [reason, setReason] = useState<string | null>(null);
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<"blocked" | "reported" | null>(null);
  const first = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !busy && close();
    window.addEventListener("keydown", onKey);
    requestAnimationFrame(() => first.current?.focus());
    return () => window.removeEventListener("keydown", onKey);
  });

  function close() {
    setOpen(false);
    setMode("menu");
    setReason(null);
    setDetails("");
    setError(null);
    if (done) onDone?.(done);
    setDone(null);
  }

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      if (mode === "block") await api("/blocks", { method: "POST", body: { userId } });
      else await api("/reports", { method: "POST", body: { userId, reason, details: details.trim() || undefined, roundId, matchId } });
      setDone(mode === "block" ? "blocked" : "reported");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={className ?? "inline-flex items-center gap-1.5 rounded-[4px] px-2.5 py-1.5 font-mono text-[11px] uppercase tracking-[0.14em] text-muted hover:bg-tint hover:text-ink"}
      >
        <Shield className="size-3.5" /> Report or block
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 grid place-items-end bg-ink/40 p-3 backdrop-blur-sm sm:place-items-center"
            onClick={(e) => e.target === e.currentTarget && !busy && close()}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="safety-title"
              initial={{ y: 30, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 30, opacity: 0 }}
              className="card max-h-[90dvh] w-full max-w-md overflow-y-auto p-6 text-left text-ink"
            >
              <div className="mb-4 flex items-start justify-between gap-4">
                <h2 id="safety-title" className="font-display text-2xl">
                  {done ? (done === "blocked" ? `${name} is blocked` : "Thanks for telling us") : mode === "report" ? `Report ${name}` : mode === "block" ? `Block ${name}?` : `${name}`}
                </h2>
                <button type="button" onClick={close} disabled={busy} aria-label="Close" className="grid size-9 shrink-0 place-items-center rounded-[4px] hover:bg-tint">
                  <Close className="size-4" />
                </button>
              </div>

              {done ? (
                <div className="space-y-5">
                  <p className="text-muted">
                    {done === "reported"
                      ? `We'll review it. ${name} is also blocked, so you won't be paired or talk again. They won't be told who reported them.`
                      : `You won't be paired or talk again, and your chat is closed. They aren't told. You can undo this on your profile.`}
                  </p>
                  <button ref={first} type="button" onClick={close} className="btn-primary w-full">Done</button>
                </div>
              ) : mode === "menu" ? (
                <div className="space-y-2">
                  <button ref={first} type="button" onClick={() => setMode("report")} className="w-full rounded-[4px] border-[1.5px] border-line px-4 py-3.5 text-left hover:border-accent/40">
                    <span className="block font-bold">Report</span>
                    <span className="text-sm text-muted">Tell us something's wrong. We'll review it, and they'll be blocked for you.</span>
                  </button>
                  <button type="button" onClick={() => setMode("block")} className="w-full rounded-[4px] border-[1.5px] border-line px-4 py-3.5 text-left hover:border-accent/40">
                    <span className="block font-bold">Block</span>
                    <span className="text-sm text-muted">Never be paired or chat again. They aren't told.</span>
                  </button>
                </div>
              ) : mode === "block" ? (
                <div className="space-y-5">
                  <p className="text-muted">You won't be paired with {name} again, your round with them ends, and any chat closes for both of you.</p>
                  {error && <p role="alert" className="text-sm text-accent">{error}</p>}
                  <div className="flex gap-2">
                    <button type="button" onClick={() => setMode("menu")} className="btn-ghost flex-1">Back</button>
                    <button ref={first} type="button" onClick={submit} disabled={busy} className="btn-primary flex-1">{busy ? "Blocking…" : "Block"}</button>
                  </div>
                </div>
              ) : (
                <div className="space-y-5">
                  <fieldset className="space-y-2">
                    <legend className="mb-2 text-sm font-bold">What happened?</legend>
                    {reasons.map(([v, label], i) => (
                      <label key={v} className={`flex cursor-pointer items-center gap-3 rounded-[4px] border-[1.5px] px-4 py-3 text-sm has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent ${reason === v ? "border-accent bg-tint" : "border-line hover:border-accent/40"}`}>
                        <input type="radio" name="reason" value={v} checked={reason === v} onChange={() => setReason(v)} className="accent-[var(--color-accent)]" autoFocus={i === 0} />
                        {label}
                      </label>
                    ))}
                  </fieldset>
                  <div>
                    <label htmlFor="report-details" className="mb-2 flex justify-between text-sm font-bold">
                      More details <span className="font-normal text-muted">optional</span>
                    </label>
                    <textarea id="report-details" value={details} onChange={(e) => setDetails(e.target.value)} maxLength={1000} rows={3} className="field resize-none" placeholder="Anything that helps us understand" />
                  </div>
                  {error && <p role="alert" className="text-sm text-accent">{error}</p>}
                  <div className="flex gap-2">
                    <button type="button" onClick={() => setMode("menu")} className="btn-ghost flex-1">Back</button>
                    <button type="button" onClick={submit} disabled={busy || !reason} className="btn-primary flex-1">{busy ? "Sending…" : "Send report"}</button>
                  </div>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
