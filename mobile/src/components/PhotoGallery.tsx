import { useState, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { placeLead, type Place } from "@/api";
import { useColors } from "@/theme/ThemeProvider";
import { Photo } from "./Photo";
import { Body, Display, Mono } from "./ui";

/**
 * A photo card: tap the left or right side to move between photos, progress bars on top,
 * the name over a soft gradient; then place, distance band and bio underneath (website: PhotoGallery).
 */
export function PhotoGallery({
  photos,
  name,
  age,
  bio,
  place,
  distance,
  children,
}: {
  photos: string[];
  name: string;
  age?: number | null;
  bio?: string | null;
  place?: Place | null;
  distance?: string | null;
  children?: ReactNode;
}) {
  const c = useColors();
  const [i, setI] = useState(0);
  const count = photos.length;
  const at = Math.min(i, Math.max(0, count - 1));

  return (
    <View>
      <View style={{ aspectRatio: 4 / 5, width: "100%", overflow: "hidden", borderRadius: c.radius, backgroundColor: c.tint }}>
        <Photo url={photos[at]} fallbackLetter={name} accessibilityLabel={`${name}, photo ${at + 1} of ${count}`} style={StyleSheet.absoluteFill} testID="gallery-photo" />
        {count > 1 && (
          <>
            <View style={{ position: "absolute", top: 10, left: 10, right: 10, flexDirection: "row", gap: 5 }}>
              {photos.map((p, n) => (
                <View key={p} style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: n === at ? "#fff" : "rgba(255,255,255,0.45)" }} />
              ))}
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Previous photo" onPress={() => setI(Math.max(0, at - 1))} style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: "34%" }} />
            <Pressable accessibilityRole="button" accessibilityLabel="Next photo" onPress={() => setI(Math.min(count - 1, at + 1))} style={{ position: "absolute", right: 0, top: 0, bottom: 0, width: "34%" }} />
          </>
        )}
        <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: "45%" }}>
          <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
            <Defs>
              <LinearGradient id="shade" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor="#000" stopOpacity="0" />
                <Stop offset="1" stopColor="#000" stopOpacity="0.62" />
              </LinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill="url(#shade)" />
          </Svg>
          <View style={{ position: "absolute", left: 18, right: 18, bottom: 16 }}>
            <Display size={30} color="#fff">
              {name}
              {age != null ? <Display size={30} color="rgba(255,255,255,0.85)">{`, ${age}`}</Display> : null}
            </Display>
            {children}
          </View>
        </View>
      </View>
      {(place || distance) && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, paddingTop: 12, paddingHorizontal: 4 }}>
          {place && (
            <View style={{ borderWidth: 1, borderColor: c.line, borderRadius: 3, paddingHorizontal: 8, paddingVertical: 4 }}>
              <Body size={12}>
                <Body size={12} muted>
                  {placeLead[place.kind]}
                </Body>{" "}
                <Body size={12} weight="semi">
                  {place.name}
                </Body>
              </Body>
            </View>
          )}
          {distance && (
            <View style={{ borderWidth: 1, borderColor: c.line, borderRadius: 3, paddingHorizontal: 8, paddingVertical: 4 }}>
              <Body size={12} muted>
                {distance}
              </Body>
            </View>
          )}
        </View>
      )}
      {bio ? (
        <View style={{ paddingTop: 14, paddingHorizontal: 4 }}>
          <Mono>About {name}</Mono>
          <Body style={{ marginTop: 6 }}>{bio}</Body>
        </View>
      ) : null}
    </View>
  );
}
