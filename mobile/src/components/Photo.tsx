import { useState } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import { Image, type ImageStyle } from "expo-image";
import { ensureMediaToken, photoUrl, useMediaToken } from "@/api";
import { useColors } from "@/theme/ThemeProvider";
import { Display } from "./ui";

/**
 * A member photo. Loads only through the server's access-checked link (/api/photos/:id?mt=…).
 * Kept in memory only: never written to the disk cache or the photo library, and cleared on sign-out.
 */
export function Photo({
  url,
  style,
  accessibilityLabel,
  fallbackLetter,
  testID,
}: {
  url: string | null | undefined;
  style?: StyleProp<ImageStyle>;
  accessibilityLabel?: string;
  /** Shown if there's no photo. */
  fallbackLetter?: string;
  testID?: string;
}) {
  const c = useColors();
  const token = useMediaToken();
  const [retried, setRetried] = useState(false);
  if (!url) {
    return (
      <View testID={testID} style={[{ backgroundColor: c.tint, alignItems: "center", justifyContent: "center" }, style as StyleProp<ViewStyle>]}>
        {fallbackLetter ? <Display color={c.accent}>{fallbackLetter.slice(0, 1).toUpperCase()}</Display> : null}
      </View>
    );
  }
  return (
    <Image
      testID={testID}
      source={{ uri: photoUrl(url, token) }}
      cachePolicy="memory"
      recyclingKey={url}
      contentFit="cover"
      transition={180}
      accessibilityLabel={accessibilityLabel}
      accessible={!!accessibilityLabel}
      style={[{ backgroundColor: c.tint }, style]}
      onError={() => {
        // The photo token may have expired while the app was in the background: get a new one, once.
        if (retried) return;
        setRetried(true);
        ensureMediaToken().catch(() => {});
      }}
    />
  );
}

/** A small mounted print; falls back to the first initial (website: Avatar). */
export function Avatar({ name, url, size = 48 }: { name: string; url?: string | null; size?: number }) {
  const c = useColors();
  return (
    <View style={{ width: size, height: size, padding: 3, backgroundColor: c.surface, borderRadius: 4, borderWidth: 1, borderColor: c.line }}>
      <Photo url={url} fallbackLetter={name} style={{ flex: 1, borderRadius: 2 }} />
    </View>
  );
}
