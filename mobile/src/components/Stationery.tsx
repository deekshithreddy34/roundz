/**
 * Stationery: the visual vocabulary of the product (website: components/Stationery.tsx).
 * Letters travel in envelopes, rounds are stamps, and a mutual yes is a red wax seal with a heart.
 */
import { useEffect, type ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withTiming } from "react-native-reanimated";
import Svg, { Circle, Defs, G, Path, RadialGradient, Stop } from "react-native-svg";
import { useColors } from "@/theme/ThemeProvider";
import { withAlpha } from "@/theme/tokens";
import { HeartPath } from "./Icons";
import { Hand, Mono } from "./ui";

/** A pink wax seal pressed with a heart. The one place the love colour lives. */
export function WaxSeal({ size = 56, press = false, testID }: { size?: number; press?: boolean; testID?: string }) {
  const c = useColors();
  const reduced = useReducedMotion();
  const scale = useSharedValue(press && !reduced ? 2.6 : 1);
  const rotate = useSharedValue(press && !reduced ? -25 : 0);
  const opacity = useSharedValue(press && !reduced ? 0 : 1);

  useEffect(() => {
    if (!press || reduced) return;
    // Pressed onto the page: drops from above, squashes, settles.
    const e = Easing.out(Easing.quad);
    scale.value = withSequence(withTiming(0.86, { duration: 380, easing: e }), withTiming(1.04, { duration: 170 }), withTiming(1, { duration: 150 }));
    rotate.value = withSequence(withTiming(4, { duration: 380, easing: e }), withTiming(-2, { duration: 170 }), withTiming(0, { duration: 150 }));
    opacity.value = withTiming(1, { duration: 200 });
  }, [press, reduced, scale, rotate, opacity]);

  const style = useAnimatedStyle(() => ({ opacity: opacity.value, transform: [{ scale: scale.value }, { rotate: `${rotate.value}deg` }] }));

  return (
    <Animated.View testID={testID} accessible={false} style={[{ width: size, height: size }, style]}>
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Defs>
          <RadialGradient id="wax" cx="38%" cy="32%" r="70%">
            <Stop offset="0" stopColor="#f27a96" />
            <Stop offset="0.45" stopColor={c.like} />
            <Stop offset="1" stopColor="#a8203f" />
          </RadialGradient>
        </Defs>
        {/* slightly uneven, like real wax */}
        <Path d="M50 3 C75 2 97 22 97 49 C98 76 77 97 50 97 C23 98 3 77 3 50 C2 24 24 4 50 3 Z" fill="url(#wax)" />
        <Circle cx="50" cy="50" r="33" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="2.5" />
        {/* the 24-unit icon heart, 40 units wide, centred */}
        <G transform="translate(30, 30) scale(1.667)">
          <Path d={HeartPath} fill="#ffffff" />
        </G>
      </Svg>
    </Animated.View>
  );
}

/** A postage stamp with a perforated edge. Put a photo inside. */
export function Stamp({ children, style, rotate = 0 }: { children: ReactNode; style?: StyleProp<ViewStyle>; rotate?: number }) {
  const c = useColors();
  return (
    <View
      style={[
        {
          backgroundColor: c.surface,
          padding: 4,
          borderWidth: 4,
          borderStyle: "dotted",
          borderColor: c.bg,
          transform: [{ rotate: `${rotate}deg` }],
          shadowColor: "#28200f",
          shadowOpacity: 0.18,
          shadowRadius: 3,
          shadowOffset: { width: 0, height: 2 },
          elevation: 3,
        },
        style,
      ]}
    >
      <View style={{ overflow: "hidden" }}>{children}</View>
    </View>
  );
}

/** A round cancellation mark, inked in the week's colour. */
export function Postmark({ top, middle, bottom, size = 70, rotate = -10 }: { top: string; middle: string; bottom?: string; size?: number; rotate?: number }) {
  const c = useColors();
  return (
    <View
      accessible={false}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        borderWidth: 2,
        borderColor: c.accent,
        alignItems: "center",
        justifyContent: "center",
        opacity: 0.82,
        transform: [{ rotate: `${rotate}deg` }],
      }}
    >
      <View style={[StyleSheet.absoluteFill, { margin: 3, borderRadius: size, borderWidth: 1, borderColor: c.accent }]} />
      <Mono size={size / 11} color={c.accent}>
        {top}
      </Mono>
      <View style={{ borderTopWidth: 1, borderBottomWidth: 1, borderColor: c.accent, marginVertical: 1, paddingHorizontal: 2 }}>
        <Mono size={size / 9} color={c.accent}>
          {middle}
        </Mono>
      </View>
      {bottom ? (
        <Mono size={size / 11} color={c.accent}>
          {bottom}
        </Mono>
      ) : null}
    </View>
  );
}

/**
 * An envelope seen from the front: the flap and the side folds, a wax seal at the point.
 * `to` is written by hand on the front; `children` sit in the corner (a postmark).
 */
export function Envelope({ to, label = "To", children, sealed = true, style, testID }: { to?: string; label?: string; children?: ReactNode; sealed?: boolean; style?: StyleProp<ViewStyle>; testID?: string }) {
  const c = useColors();
  const paper = withAlpha(c.text, 0.06);
  return (
    <View testID={testID} style={[{ aspectRatio: 8 / 5, width: "100%" }, style]}>
      <Svg width="100%" height="100%" viewBox="0 0 160 100" preserveAspectRatio="none" style={StyleSheet.absoluteFill}>
        <Path d="M2 2 H158 V98 H2 Z" fill={c.surface} stroke={paper} strokeWidth="1" />
        <Path d="M2 98 L64 44 M158 98 L96 44" stroke={withAlpha(c.text, 0.1)} strokeWidth="0.8" fill="none" />
        <Path d="M2 2 L80 58 L158 2 Z" fill={c.surface} stroke={withAlpha(c.text, 0.12)} strokeWidth="0.8" />
      </Svg>
      {sealed && (
        <View style={{ position: "absolute", left: "50%", top: "58%", marginLeft: -20, marginTop: -20 }}>
          <WaxSeal size={40} />
        </View>
      )}
      <View style={{ position: "absolute", left: 16, right: 16, bottom: 12, flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between" }}>
        {to ? (
          <View>
            <Mono size={9}>{label}</Mono>
            <Hand size={34}>{to}</Hand>
          </View>
        ) : (
          <View />
        )}
        {children}
      </View>
    </View>
  );
}
