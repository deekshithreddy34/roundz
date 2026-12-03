import { useEffect, useState } from "react";
import { api, type Place, type PlaceKind } from "../api";

const kinds: [PlaceKind, string, string][] = [
  ["COLLEGE", "College", "e.g. St. Xavier's College"],
  ["WORK", "Work", "e.g. Infosys, Whitefield"],
  ["HANGOUT", "Somewhere I hang out", "e.g. Third Wave Coffee, Indiranagar"],
];

/** Pick College, Work or a hangout, then name it. Names others already use are suggested. */
export function PlaceEditor({ place, onSaved }: { place: Place | null; onSaved: () => void }) {
  const [kind, setKind] = useState<PlaceKind>(place?.kind ?? "COLLEGE");
  const [name, setName] = useState(place?.name ?? "");
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const changed = kind !== place?.kind || name.trim() !== (place?.name ?? "");

  useEffect(() => {
    const q = name.trim();
    if (q.length < 2) return setSuggestions([]);
    const t = setTimeout(() => {
      api<string[]>(`/places?kind=${kind}&q=${encodeURIComponent(q)}`).then((s) => setSuggestions(s.filter((x) => x !== q))).catch(() => {});
    }, 200);
    return () => clearTimeout(t);
  }, [name, kind]);

  async function save(body: unknown, ok: string) {
    setSaving(true);
    setMsg(null);
    try {
      await api("/me/place", { method: "PUT", body });
      onSaved();
      setMsg({ ok: true, text: ok });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save({ kind, name }, "Saved");
      }}
      className="space-y-4"
    >
      <fieldset>
        <legend className="sr-only">Kind of place</legend>
        <div className="grid grid-cols-3 gap-2">
          {kinds.map(([v, label]) => (
            <label key={v} className={`cursor-pointer rounded-[4px] border-[1.5px] px-2 py-3 text-center text-sm font-semibold transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent ${kind === v ? "border-accent bg-tint text-accent" : "border-line hover:border-accent/40"}`}>
              <input type="radio" name="placeKind" value={v} checked={kind === v} onChange={() => (setKind(v), setMsg(null))} className="sr-only" />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      <div>
        <label htmlFor="place-name" className="mb-2 block text-sm font-bold">Name</label>
        <input
          id="place-name"
          value={name}
          onChange={(e) => (setName(e.target.value), setMsg(null))}
          maxLength={80}
          className="field"
          autoComplete="off"
          placeholder={kinds.find((k) => k[0] === kind)![2]}
        />
        {suggestions.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5" aria-label="Names other members use">
            {suggestions.map((s) => (
              <button key={s} type="button" onClick={() => (setName(s), setSuggestions([]))} className="rounded-[3px] border border-line px-2 py-1 text-xs hover:border-accent/50">
                {s}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className={`text-sm ${msg ? (msg.ok ? "text-like" : "text-accent") : "text-muted"}`} role={msg ? "status" : undefined}>
          {msg ? msg.text : place ? "Shown under your photos" : "Optional"}
        </span>
        <div className="flex gap-2">
          {place && (
            <button type="button" disabled={saving} onClick={() => (setName(""), save({ kind: null }, "Removed"))} className="btn-ghost px-4 py-2.5 text-sm">
              Remove
            </button>
          )}
          <button disabled={saving || !changed || name.trim().length < 2} className="btn-primary px-5 py-2.5 text-sm">
            {saving ? "Saving…" : "Save"}
          </button>
        </div>
      </div>
    </form>
  );
}
