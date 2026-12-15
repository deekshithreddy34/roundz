import { useState } from "react";
import { View } from "react-native";
import * as Location from "expo-location";
import { api } from "@/api";
import { useColors } from "@/theme/ThemeProvider";
import { Body, Button } from "../ui";

export const LOCATION_OFF = "Location is off for Roundz. Turn it on in your phone's settings, then try again.";

/**
 * Saves the phone's location once, with permission (optional). Nothing runs in the background.
 * The server never shows it to anyone; partners only see a rough band like "Under 5 km away".
 */
export function LocationEditor({ savedAt, onSaved }: { savedAt: string | null; onSaved: () => void }) {
  const c = useColors();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function share() {
    setBusy(true);
    setMsg(null);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== "granted") {
        setMsg({ ok: false, text: LOCATION_OFF });
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      await api("/me/location", { method: "PUT", body: { lat: pos.coords.latitude, lng: pos.coords.longitude } });
      onSaved();
      setMsg({ ok: true, text: "Location saved" });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message || "Couldn't get your location." });
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    setMsg(null);
    try {
      await api("/me/location", { method: "DELETE" });
      onSaved();
      setMsg({ ok: true, text: "Location removed" });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ gap: 12 }}>
      <Body size={14}>
        {savedAt ? (
          <>
            Saved on{" "}
            <Body size={14} weight="semi">
              {new Date(savedAt).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}
            </Body>
          </>
        ) : (
          "Not shared yet."
        )}
      </Body>
      {msg && (
        <Body size={14} color={msg.ok ? c.like : c.accent} accessibilityRole={msg.ok ? "summary" : "alert"}>
          {msg.text}
        </Body>
      )}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        <Button
          title={savedAt ? "Update to where I am now" : "Use my current location"}
          size="sm"
          busy={busy}
          busyTitle="Getting location…"
          onPress={share}
        />
        {savedAt && <Button title="Remove" variant="ghost" size="sm" disabled={busy} onPress={remove} />}
      </View>
    </View>
  );
}
