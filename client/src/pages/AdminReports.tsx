import { useEffect, useState } from "react";
import { api } from "../api";

type Person = { id: string; firstName: string | null; email: string; bio: string | null; status: string; photos: string[] };
type Report = {
  id: string;
  reason: string;
  details: string | null;
  status: "OPEN" | "DISMISSED" | "ACTIONED";
  adminNote: string | null;
  createdAt: string;
  reporter: Person;
  reported: Person;
  timesReported: number;
  intros: { from: string; text: string }[];
  messages: { senderId: string; body: string; createdAt: string }[];
};

const reasonLabel: Record<string, string> = {
  HARASSMENT: "Harassment",
  INAPPROPRIATE: "Inappropriate",
  FAKE_PROFILE: "Fake profile",
  UNDERAGE: "Might be under 18",
  SPAM: "Spam or scam",
  OTHER: "Other",
};
const chip = (active: boolean) =>
  `rounded-full px-4 py-1.5 text-sm font-semibold transition ${active ? "bg-surface text-ink shadow-[var(--shadow-soft)]" : "text-muted hover:text-ink"}`;

function ReportCard({ r, onDone }: { r: Report; onDone: () => void }) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmSuspend, setConfirmSuspend] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [zoom, setZoom] = useState<string | null>(null);
  const nameOf = (id: string) => (id === r.reported.id ? r.reported.firstName : r.reporter.firstName) ?? "Someone";

  async function act(action: "DISMISS" | "SUSPEND" | "RESOLVE") {
    setBusy(true);
    setError(null);
    try {
      await api(`/admin/reports/${r.id}`, { method: "PATCH", body: { action, note: note || undefined } });
      onDone();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <article className="card space-y-5 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-accent">{reasonLabel[r.reason] ?? r.reason}</p>
          <h3 className="font-display text-2xl">
            {r.reported.firstName ?? "Someone"} <span className="text-base text-muted">reported by {r.reporter.firstName ?? "someone"}</span>
          </h3>
          <p className="text-xs text-muted">
            {r.reported.email} · {new Date(r.createdAt).toLocaleString()} · account {r.reported.status.toLowerCase()}
          </p>
        </div>
        {r.timesReported > 1 && <span className="rounded-full bg-accent px-3 py-1 text-xs font-bold text-accent-ink">Reported {r.timesReported} times</span>}
      </div>

      <div className="grid gap-5 md:grid-cols-[200px_minmax(0,1fr)]">
        <div className="space-y-2">
          <div className="grid grid-cols-3 gap-1.5">
            {r.reported.photos.map((src, i) => (
              <button key={src} onClick={() => setZoom(src)} aria-label={`Enlarge photo ${i + 1}`} className="overflow-hidden rounded-[4px]">
                <img src={src} alt="" className="aspect-[4/5] w-full object-cover" />
              </button>
            ))}
          </div>
          {r.reported.bio && <p className="whitespace-pre-line text-sm">{r.reported.bio}</p>}
        </div>

        <div className="space-y-4 text-sm">
          {r.details && (
            <div>
              <p className="mb-1 font-bold">What they told us</p>
              <p className="whitespace-pre-line rounded-[4px] bg-tint p-3">{r.details}</p>
            </div>
          )}
          {r.intros.length > 0 && (
            <div>
              <p className="mb-1 font-bold">Round letters</p>
              <ul className="space-y-1.5">
                {r.intros.map((i, n) => (
                  <li key={n} className={`rounded-[4px] p-3 ${i.from === r.reported.id ? "bg-tint" : "border border-line"}`}>
                    <span className="font-semibold">{nameOf(i.from)}:</span> {i.text}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {r.messages.length > 0 && (
            <div>
              <p className="mb-1 font-bold">Last {r.messages.length} chat messages</p>
              <ul className="max-h-64 space-y-1.5 overflow-y-auto">
                {r.messages.map((m, n) => (
                  <li key={n} className={`rounded-[4px] p-2.5 ${m.senderId === r.reported.id ? "bg-tint" : "border border-line"}`}>
                    <span className="font-semibold">{nameOf(m.senderId)}:</span> {m.body}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {!r.details && !r.intros.length && !r.messages.length && <p className="text-muted">No letters or messages attached.</p>}
        </div>
      </div>

      {r.status === "OPEN" ? (
        <div className="space-y-3 border-t border-line pt-4">
          <label htmlFor={`note-${r.id}`} className="sr-only">Note for your records</label>
          <input id={`note-${r.id}`} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} className="field" placeholder="Note for your records (optional)" />
          {error && <p role="alert" className="text-sm text-accent">{error}</p>}
          {confirmSuspend ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm">Suspend {r.reported.firstName}? They're removed from rooms and can't play again.</span>
              <button onClick={() => setConfirmSuspend(false)} disabled={busy} className="btn-ghost px-4 py-2 text-sm">Cancel</button>
              <button onClick={() => act("SUSPEND")} disabled={busy} className="btn-primary px-4 py-2 text-sm">Yes, suspend</button>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              <button onClick={() => act("DISMISS")} disabled={busy} className="btn-ghost px-4 py-2 text-sm">Dismiss</button>
              <button onClick={() => act("RESOLVE")} disabled={busy} className="btn-soft px-4 py-2 text-sm">Mark handled</button>
              <button onClick={() => setConfirmSuspend(true)} disabled={busy} className="btn-primary px-4 py-2 text-sm">Suspend {r.reported.firstName}</button>
            </div>
          )}
        </div>
      ) : (
        <p className="border-t border-line pt-4 text-sm text-muted">
          {r.status === "DISMISSED" ? "Dismissed" : "Actioned"}
          {r.adminNote ? ` · ${r.adminNote}` : ""}
        </p>
      )}

      {zoom && (
        <button onClick={() => setZoom(null)} className="fixed inset-0 z-50 grid place-items-center bg-ink/70 p-6" aria-label="Close photo">
          <img src={zoom} alt="" className="max-h-full max-w-full rounded-[4px]" />
        </button>
      )}
    </article>
  );
}

export function Reports() {
  const [filter, setFilter] = useState<Report["status"]>("OPEN");
  const [rows, setRows] = useState<Report[] | null>(null);
  const load = () => api<Report[]>(`/admin/reports?status=${filter}`).then(setRows).catch(() => setRows([]));
  useEffect(() => {
    setRows(null);
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter]);

  return (
    <div className="space-y-5">
      <div className="flex w-fit gap-1 rounded-full bg-tint p-1" role="tablist" aria-label="Report status">
        {(["OPEN", "ACTIONED", "DISMISSED"] as const).map((s) => (
          <button key={s} role="tab" aria-selected={filter === s} onClick={() => setFilter(s)} className={chip(filter === s)}>
            {s === "OPEN" ? "To review" : s === "ACTIONED" ? "Actioned" : "Dismissed"}
          </button>
        ))}
      </div>
      {rows === null ? (
        <p className="text-muted">Loading…</p>
      ) : rows.length === 0 ? (
        <p className="card p-8 text-center text-muted">{filter === "OPEN" ? "No reports to review." : "Nothing here yet."}</p>
      ) : (
        rows.map((r) => <ReportCard key={r.id} r={r} onDone={load} />)
      )}
    </div>
  );
}
