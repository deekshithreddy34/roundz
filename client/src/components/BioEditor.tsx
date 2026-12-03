import { useState } from "react";
import { api } from "../api";

const MAX = 300;

/** Edit the few lines shown under your photos. */
export function BioEditor({ bio, onSaved }: { bio: string | null; onSaved: () => void }) {
  const [text, setText] = useState(bio ?? "");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const changed = text.trim() !== (bio ?? "");

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      await api("/me/bio", { method: "PUT", body: { bio: text } });
      onSaved();
      setMsg({ ok: true, text: "Saved" });
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-3">
      <label htmlFor="bio-edit" className="sr-only">Your bio</label>
      <textarea
        id="bio-edit"
        value={text}
        onChange={(e) => (setText(e.target.value), setMsg(null))}
        maxLength={MAX}
        rows={4}
        className="field resize-none"
        placeholder="What you love doing, what you're into lately, a good first question to ask you…"
      />
      <div className="flex items-center justify-between gap-4">
        <span className={`text-sm ${msg ? (msg.ok ? "text-like" : "text-accent") : "text-muted"}`} role={msg ? "status" : undefined}>
          {msg ? msg.text : `${text.length}/${MAX} · shown under your photos`}
        </span>
        <button disabled={saving || !changed} className="btn-primary px-5 py-2.5 text-sm">
          {saving ? "Saving…" : "Save bio"}
        </button>
      </div>
    </form>
  );
}
