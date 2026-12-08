import { useState } from "react";
import { api } from "../api";
import { Geolocation } from "@capacitor/geolocation";
import { isNative } from "../platform";

const why: Record<number, string> = {
  1: "Location is blocked for this site. Allow it in your browser's site settings, then try again.",
  2: "Couldn't find your location. Check that location is on for your device.",
  3: "Finding your location took too long. Try again.",
};

/** Saves the device's location once, with permission. Nothing runs in the background. */
export function LocationEditor({ savedAt, onSaved }: { savedAt: string | null; onSaved: () => void }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function share() {
    if (isNative()) {
      setBusy(true);
      setMsg(null);
      try {
        const perm = await Geolocation.requestPermissions({ permissions: ["location"] });
        if (perm.location === "denied") throw Object.assign(new Error(), { code: 1 });
        const pos = await Geolocation.getCurrentPosition({ enableHighAccuracy: true, timeout: 15_000 });
        await api("/me/location", { method: "PUT", body: { lat: pos.coords.latitude, lng: pos.coords.longitude } });
        onSaved();
        setMsg({ ok: true, text: "Location saved" });
      } catch (e) {
        const code = (e as { code?: number }).code;
        setMsg({ ok: false, text: code === 1 ? "Location is off for Roundz. Turn it on in your phone's settings, then try again." : (e as Error).message || "Couldn't get your location." });
      } finally {
        setBusy(false);
      }
      return;
    }
    if (!("geolocation" in navigator)) {
      setMsg({ ok: false, text: "This browser can't share a location." });
      return;
    }
    setBusy(true);
    setMsg(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          await api("/me/location", { method: "PUT", body: { lat: pos.coords.latitude, lng: pos.coords.longitude } });
          onSaved();
          setMsg({ ok: true, text: "Location saved" });
        } catch (e) {
          setMsg({ ok: false, text: (e as Error).message });
        } finally {
          setBusy(false);
        }
      },
      (err) => {
        setMsg({ ok: false, text: why[err.code] ?? "Couldn't get your location." });
        setBusy(false);
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 60_000 },
    );
  }

  async function remove() {
    setBusy(true);
    try {
      await api("/me/location", { method: "DELETE" });
      onSaved();
      setMsg({ ok: true, text: "Location removed" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      <p className="text-sm">
        {savedAt ? <>Saved on <span className="font-semibold">{new Date(savedAt).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}</span></> : "Not shared yet."}
      </p>
      {msg && (
        <p role={msg.ok ? "status" : "alert"} className={`text-sm ${msg.ok ? "text-like" : "text-accent"}`}>
          {msg.text}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={share} disabled={busy} className="btn-primary px-5 py-2.5 text-sm">
          {busy ? "Getting location…" : savedAt ? "Update to where I am now" : "Use my current location"}
        </button>
        {savedAt && (
          <button type="button" onClick={remove} disabled={busy} className="btn-ghost px-4 py-2.5 text-sm">
            Remove
          </button>
        )}
      </div>
    </div>
  );
}
