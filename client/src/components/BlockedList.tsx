import { useEffect, useState } from "react";
import { api } from "../api";

type Blocked = { id: string; firstName: string | null; blockedAt: string };

/** People you've blocked, with a way to undo it. */
export function BlockedList() {
  const [rows, setRows] = useState<Blocked[] | null>(null);
  const load = () => api<Blocked[]>("/blocks").then(setRows).catch(() => setRows([]));
  useEffect(() => {
    load();
  }, []);

  async function unblock(id: string) {
    await api(`/blocks/${id}`, { method: "DELETE" });
    load();
  }

  if (!rows) return null;
  if (!rows.length) return <p className="text-sm text-muted">You haven't blocked anyone.</p>;
  return (
    <ul className="divide-y divide-line">
      {rows.map((r) => (
        <li key={r.id} className="flex items-center justify-between gap-4 py-3 text-sm">
          <span>
            <span className="font-semibold">{r.firstName ?? "Someone"}</span>
            <span className="text-muted"> · blocked {new Date(r.blockedAt).toLocaleDateString()}</span>
          </span>
          <button onClick={() => unblock(r.id)} className="font-semibold text-accent hover:underline">
            Unblock
          </button>
        </li>
      ))}
    </ul>
  );
}
