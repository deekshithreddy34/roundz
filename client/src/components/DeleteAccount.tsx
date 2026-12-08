import { useState } from "react";
import { api } from "../api";
import { useAuth } from "../auth";

/** Permanently deletes the account. Both app stores require this inside the app. */
export function DeleteAccount() {
  const { logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("/me", { method: "DELETE", body: { confirm: typed.trim() } });
      await logout();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="text-sm font-semibold text-accent hover:underline">
        Delete my account
      </button>
    );
  }

  return (
    <form onSubmit={remove} className="space-y-3 rounded-[4px] border-[1.5px] border-accent/40 p-4">
      <p className="text-sm">
        This deletes your profile, photos, matches and messages for good. People you've written to won't see your letters any more. It can't be
        undone.
      </p>
      <label htmlFor="confirm-delete" className="block text-sm font-bold">
        Type DELETE to confirm
      </label>
      <input id="confirm-delete" value={typed} onChange={(e) => setTyped(e.target.value)} className="field" autoComplete="off" autoCapitalize="characters" />
      {error && (
        <p role="alert" className="text-sm text-accent">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button type="button" onClick={() => (setOpen(false), setTyped(""))} disabled={busy} className="btn-ghost flex-1">
          Keep my account
        </button>
        <button disabled={busy || typed.trim() !== "DELETE"} className="btn-primary flex-1">
          {busy ? "Deleting…" : "Delete forever"}
        </button>
      </div>
    </form>
  );
}
