import { useEffect, useState } from "react";
import { View } from "react-native";
import { api, type Place, type PlaceKind } from "@/api";
import { useColors } from "@/theme/ThemeProvider";
import { Body, Button, Chip, Choice, Field, Label } from "../ui";

const kinds: [PlaceKind, string, string][] = [
  ["COLLEGE", "College", "e.g. St. Xavier's College"],
  ["WORK", "Work", "e.g. Infosys, Whitefield"],
  ["HANGOUT", "Somewhere I hang out", "e.g. Third Wave Coffee, Indiranagar"],
];

/** Pick College, Work or a hangout, then name it. Names others already use are suggested (website: PlaceEditor). */
export function PlaceEditor({ place, onSaved }: { place: Place | null; onSaved: () => void }) {
  const c = useColors();
  const [kind, setKind] = useState<PlaceKind>(place?.kind ?? "COLLEGE");
  const [name, setName] = useState(place?.name ?? "");
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const changed = kind !== place?.kind || name.trim() !== (place?.name ?? "");

  useEffect(() => {
    const q = name.trim();
    if (q.length < 2) {
      setSuggestions([]);
      return;
    }
    const t = setTimeout(() => {
      api<string[]>(`/places?kind=${kind}&q=${encodeURIComponent(q)}`)
        .then((s) => setSuggestions(s.filter((x) => x !== q)))
        .catch(() => {});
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
    <View style={{ gap: 16 }}>
      <Choice
        options={kinds.map(([v, label]) => [v, label] as [PlaceKind, string])}
        value={kind}
        onChange={(v) => {
          setKind(v);
          setMsg(null);
        }}
      />
      <View>
        <Label>Name</Label>
        <Field
          accessibilityLabel="Place name"
          value={name}
          onChangeText={(v) => {
            setName(v);
            setMsg(null);
          }}
          maxLength={80}
          autoComplete="off"
          placeholder={kinds.find((k) => k[0] === kind)![2]}
        />
        {suggestions.length > 0 && (
          <View accessibilityLabel="Names other members use" style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
            {suggestions.map((s) => (
              <Chip
                key={s}
                onPress={() => {
                  setName(s);
                  setSuggestions([]);
                }}
              >
                {s}
              </Chip>
            ))}
          </View>
        )}
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <Body size={13} color={msg ? (msg.ok ? c.like : c.accent) : c.muted} style={{ flex: 1 }}>
          {msg ? msg.text : place ? "Shown under your photos" : "Optional"}
        </Body>
        {place && (
          <Button
            title="Remove"
            variant="ghost"
            size="sm"
            disabled={saving}
            onPress={() => {
              setName("");
              save({ kind: null }, "Removed");
            }}
          />
        )}
        <Button title="Save" size="sm" busy={saving} busyTitle="Saving…" disabled={!changed || name.trim().length < 2} onPress={() => save({ kind, name }, "Saved")} />
      </View>
    </View>
  );
}
