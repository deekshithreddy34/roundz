import { useState } from "react";
import { View } from "react-native";
import { api } from "@/api";
import { useAuth } from "@/auth/AuthProvider";
import { useColors } from "@/theme/ThemeProvider";
import { withAlpha } from "@/theme/tokens";
import { Body, Button, ErrorText, Field, Label } from "../ui";

/** Permanently deletes the account. Both app stores require this inside the app (website: DeleteAccount). */
export function DeleteAccount() {
  const c = useColors();
  const { logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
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

  if (!open) return <Button title="Delete my account" variant="link" onPress={() => setOpen(true)} />;

  return (
    <View style={{ gap: 12, borderWidth: 1.5, borderColor: withAlpha(c.accent, 0.4), borderRadius: c.radius, padding: 16 }}>
      <Body size={14}>
        This deletes your profile, photos, matches and messages for good. People you've written to won't see your letters any more. It can't be undone.
      </Body>
      <View>
        <Label>Type DELETE to confirm</Label>
        <Field accessibilityLabel="Type DELETE to confirm" value={typed} onChangeText={setTyped} autoCapitalize="characters" autoCorrect={false} />
      </View>
      {error && <ErrorText>{error}</ErrorText>}
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Button
          title="Keep my account"
          variant="ghost"
          disabled={busy}
          onPress={() => {
            setOpen(false);
            setTyped("");
          }}
          style={{ flex: 1 }}
        />
        <Button title="Delete forever" busy={busy} busyTitle="Deleting…" disabled={typed.trim() !== "DELETE"} onPress={remove} style={{ flex: 1 }} />
      </View>
    </View>
  );
}
