import { useState } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { api, uploadPhoto, type Photo as PhotoT } from "@/api";
import { shrinkForUpload } from "@/lib/image";
import { useColors } from "@/theme/ThemeProvider";
import { withAlpha } from "@/theme/tokens";
import { Camera, Check, Close, Lock, Plus } from "./Icons";
import { Photo } from "./Photo";
import { Body, ErrorText, Mono } from "./ui";

const SLOTS = 3;

const tips = ["Recent photos of just you, face clearly visible", "Good natural light, in focus", "No group shots, sunglasses or heavy filters"];

/** Opens the system photo picker. Returns null if the person backs out. */
export async function pickPhoto(): Promise<{ uri: string; width: number; height: number } | null> {
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: false, quality: 1, exif: false });
  if (res.canceled || !res.assets?.[0]) return null;
  const a = res.assets[0];
  return { uri: a.uri, width: a.width, height: a.height };
}

/** Three photo slots: add, replace, remove, and choose the main photo (website: PhotoManager). */
export function PhotoManager({ photos, onChange }: { photos: PhotoT[]; onChange: (photos: PhotoT[]) => void }) {
  const c = useColors();
  const [uploading, setUploading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const count = photos.length;
  const busy = uploading || busyId !== null;

  async function add() {
    setError(null);
    const picked = await pickPhoto().catch(() => null);
    if (!picked) return;
    setUploading(true);
    try {
      onChange(await uploadPhoto(await shrinkForUpload(picked)));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setUploading(false);
    }
  }

  async function remove(id: string) {
    setBusyId(id);
    setError(null);
    try {
      onChange((await api<{ photos: PhotoT[] }>(`/me/photos/${id}`, { method: "DELETE" })).photos);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusyId(null);
    }
  }

  /** Puts `id` first, keeping the others in order. */
  async function makeMain(id: string) {
    setBusyId(id);
    setError(null);
    try {
      const ids = [id, ...photos.filter((p) => p.id !== id).map((p) => p.id)];
      onChange((await api<{ photos: PhotoT[] }>("/me/photos/order", { method: "PUT", body: { ids } })).photos);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusyId(null);
    }
  }

  /**
   * Swaps one photo for a new one in the same place. The server holds at most three, so the old one is
   * removed only after a new one has been picked, then the new one is moved into the old one's place.
   */
  async function replace(id: string, index: number) {
    setError(null);
    const picked = await pickPhoto().catch(() => null);
    if (!picked) return;
    setBusyId(id);
    try {
      const image = await shrinkForUpload(picked);
      await api(`/me/photos/${id}`, { method: "DELETE" });
      let list: PhotoT[];
      try {
        list = await uploadPhoto(image);
      } catch (err) {
        // The old photo is gone; show the list as it is now so they can add one again.
        onChange((await api<{ photos: PhotoT[] }>("/me").catch(() => ({ photos: photos.filter((p) => p.id !== id) }))).photos);
        throw err;
      }
      const fresh = list[list.length - 1];
      if (fresh && index < list.length - 1) {
        const ids = list.filter((p) => p.id !== fresh.id).map((p) => p.id);
        ids.splice(index, 0, fresh.id);
        list = (await api<{ photos: PhotoT[] }>("/me/photos/order", { method: "PUT", body: { ids } })).photos;
      }
      onChange(list);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusyId(null);
    }
  }

  const slot = (i: number) => {
    const photo = photos[i];
    const main = i === 0;
    const size = main ? { flex: 2, aspectRatio: 4 / 5 } : { flex: 1, aspectRatio: 4 / 5 };
    if (photo) {
      return (
        <View key={photo.id} style={[size, { borderRadius: c.radius + 6, overflow: "hidden", backgroundColor: c.tint }]}>
          <Photo url={photo.url} accessibilityLabel={`Your photo ${i + 1}`} style={{ width: "100%", height: "100%" }} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Remove photo ${i + 1}`}
            disabled={busy}
            onPress={() => remove(photo.id)}
            hitSlop={6}
            style={{ position: "absolute", top: 6, right: 6, width: 28, height: 28, borderRadius: 14, backgroundColor: withAlpha(c.surface, 0.9), alignItems: "center", justifyContent: "center" }}
          >
            <Close size={14} color={c.text} />
          </Pressable>
          <View style={{ position: "absolute", left: 6, right: 6, bottom: 6, gap: 4 }}>
            {main ? (
              <View style={{ alignSelf: "flex-start", backgroundColor: withAlpha(c.surface, 0.9), borderRadius: 12, paddingHorizontal: 9, paddingVertical: 3 }}>
                <Body size={11} weight="bold">
                  ★ Main photo
                </Body>
              </View>
            ) : (
              <SmallAction label="Make main" a11y={`Make photo ${i + 1} your main photo`} disabled={busy} onPress={() => makeMain(photo.id)} />
            )}
            <SmallAction label="Replace" a11y={`Replace photo ${i + 1}`} disabled={busy} onPress={() => replace(photo.id, i)} />
          </View>
          {busyId === photo.id && (
            <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: withAlpha(c.surface, 0.55), alignItems: "center", justifyContent: "center" }}>
              <ActivityIndicator color={c.accent} />
            </View>
          )}
        </View>
      );
    }
    const next = i === count;
    return (
      <Pressable
        key={`empty-${i}`}
        accessibilityRole="button"
        accessibilityLabel={main ? "Add your main photo" : "Add photo"}
        accessibilityState={{ disabled: !next || busy }}
        disabled={!next || busy}
        onPress={add}
        style={[
          size,
          {
            borderRadius: c.radius + 6,
            borderWidth: 2,
            borderStyle: "dashed",
            borderColor: next ? withAlpha(c.accent, 0.45) : c.line,
            backgroundColor: next ? c.tint : withAlpha(c.surface, 0.5),
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
          },
        ]}
      >
        {uploading && next ? (
          <ActivityIndicator color={c.accent} accessibilityLabel="Uploading" />
        ) : (
          <>
            <View style={{ width: main ? 46 : 34, height: main ? 46 : 34, borderRadius: 4, backgroundColor: next ? c.accent : c.line, alignItems: "center", justifyContent: "center" }}>
              {main ? <Camera size={20} color={next ? c.accentText : c.muted} /> : <Plus size={16} color={next ? c.accentText : c.muted} />}
            </View>
            <Body size={12} weight="bold" color={next ? c.accent : c.muted} style={{ textAlign: "center" }}>
              {main ? "Add your main photo" : "Add photo"}
            </Body>
          </>
        )}
      </Pressable>
    );
  };

  return (
    <View style={{ gap: 16 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <Body weight="bold" size={14}>
          {count} of {SLOTS} added
        </Body>
        <View style={{ flexDirection: "row", gap: 4, width: 96 }}>
          {Array.from({ length: SLOTS }, (_, i) => (
            <View key={i} style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: i < count ? c.accent : c.line }} />
          ))}
        </View>
      </View>

      {/* Main photo large on the left, two smaller on the right. */}
      <View style={{ flexDirection: "row", gap: 10 }}>
        {slot(0)}
        <View style={{ flex: 1, gap: 10 }}>
          {slot(1)}
          {slot(2)}
        </View>
      </View>

      {error && <ErrorText>{error}</ErrorText>}

      <View style={{ backgroundColor: c.tint, borderRadius: c.radius, padding: 14, gap: 6 }}>
        <Mono color={c.text}>What gets approved</Mono>
        {tips.map((t) => (
          <View key={t} style={{ flexDirection: "row", gap: 8, alignItems: "flex-start" }}>
            <View style={{ marginTop: 3 }}>
              <Check size={15} color="#2f7a4f" />
            </View>
            <Body size={14} style={{ flex: 1 }}>
              {t}
            </Body>
          </View>
        ))}
      </View>
      <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
        <Lock size={14} color={c.muted} />
        <Body size={12} muted style={{ flex: 1 }}>
          Only the person in your round, and people you match with, can see your photos.
        </Body>
      </View>
    </View>
  );
}

function SmallAction({ label, a11y, onPress, disabled }: { label: string; a11y: string; onPress: () => void; disabled?: boolean }) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({ backgroundColor: withAlpha(c.surface, 0.9), borderRadius: 12, paddingVertical: 3, alignItems: "center", opacity: pressed ? 0.7 : 1 })}
    >
      <Body size={11} weight="bold">
        {label}
      </Body>
    </Pressable>
  );
}
