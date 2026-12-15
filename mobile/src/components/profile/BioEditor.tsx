import { useState } from "react";
import { View } from "react-native";
import { api } from "@/api";
import { useColors } from "@/theme/ThemeProvider";
import { Body, Button, Field } from "../ui";

const MAX = 300;

/** Edit the few lines shown under your photos (website: BioEditor). */
export function BioEditor({ bio, onSaved }: { bio: string | null; onSaved: () => void }) {
  const c = useColors();
  const [text, setText] = useState(bio ?? "");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const changed = text.trim() !== (bio ?? "");

  async function save() {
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
    <View style={{ gap: 12 }}>
      <Field
        accessibilityLabel="Your bio"
        value={text}
        onChangeText={(v) => {
          setText(v);
          setMsg(null);
        }}
        maxLength={MAX}
        multiline
        numberOfLines={4}
        style={{ minHeight: 104 }}
        placeholder="What you love doing, what you're into lately, a good first question to ask you…"
      />
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <Body size={13} color={msg ? (msg.ok ? c.like : c.accent) : c.muted} accessibilityRole={msg && !msg.ok ? "alert" : undefined} style={{ flex: 1 }}>
          {msg ? msg.text : `${text.length}/${MAX} · shown under your photos`}
        </Body>
        <Button title="Save bio" size="sm" busy={saving} busyTitle="Saving…" disabled={!changed} onPress={save} />
      </View>
    </View>
  );
}
