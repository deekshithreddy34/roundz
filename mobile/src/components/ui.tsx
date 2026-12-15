import { forwardRef, type ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputInstance,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { SafeAreaView, type Edge } from "react-native-safe-area-context";
import { useColors } from "@/theme/ThemeProvider";
import { fonts, withAlpha } from "@/theme/tokens";

/* ---------- type ---------- */

type TextProps = {
  children?: ReactNode;
  style?: StyleProp<TextStyle>;
  color?: string;
  testID?: string;
  numberOfLines?: number;
  accessibilityRole?: "header" | "text" | "alert" | "summary" | "link";
  onPress?: () => void;
  accessibilityLabel?: string;
};

/** Newsreader. Headings, letters and anything that should feel written. */
export function Display({ children, style, color, size = 30, italic, ...rest }: TextProps & { size?: number; italic?: boolean }) {
  const c = useColors();
  return (
    <Text
      {...rest}
      style={[{ fontFamily: italic ? fonts.displayItalic : fonts.display, fontSize: size, lineHeight: Math.round(size * 1.15), color: color ?? c.text, letterSpacing: -0.3 }, style]}
    >
      {children}
    </Text>
  );
}

/** Instrument Sans. Everything you read. */
export function Body({
  children,
  style,
  color,
  size = 15,
  weight = "regular",
  muted,
  ...rest
}: TextProps & { size?: number; weight?: "regular" | "medium" | "semi" | "bold"; muted?: boolean }) {
  const c = useColors();
  const family = { regular: fonts.body, medium: fonts.bodyMedium, semi: fonts.bodySemi, bold: fonts.bodyBold }[weight];
  return (
    <Text {...rest} style={[{ fontFamily: family, fontSize: size, lineHeight: Math.round(size * 1.5), color: color ?? (muted ? c.muted : c.text) }, style]}>
      {children}
    </Text>
  );
}

/** IBM Plex Mono, small and uppercase. Labels, postmarks, timers. */
export function Mono({ children, style, color, size = 10, upper = true, ...rest }: TextProps & { size?: number; upper?: boolean }) {
  const c = useColors();
  return (
    <Text
      {...rest}
      style={[{ fontFamily: fonts.mono, fontSize: size, letterSpacing: upper ? size * 0.16 : 0, textTransform: upper ? "uppercase" : "none", color: color ?? c.muted }, style]}
    >
      {children}
    </Text>
  );
}

/** Caveat. Names written by hand on envelopes. */
export function Hand({ children, style, color, size = 28, ...rest }: TextProps & { size?: number }) {
  const c = useColors();
  return (
    <Text {...rest} style={[{ fontFamily: fonts.hand, fontSize: size, lineHeight: Math.round(size * 1.1), color: color ?? c.text }, style]}>
      {children}
    </Text>
  );
}

/** A small mono label with a short rule in front, in the accent colour (website: .eyebrow). */
export function Eyebrow({ children, center, style }: { children: ReactNode; center?: boolean; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  return (
    <View style={[{ flexDirection: "row", alignItems: "center", gap: 8, justifyContent: center ? "center" : "flex-start" }, style]}>
      <View style={{ width: 18, height: 1.5, backgroundColor: c.accent }} />
      <Mono color={c.accent} size={10.5}>
        {children}
      </Mono>
    </View>
  );
}

export function ErrorText({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  const c = useColors();
  return (
    <Body accessibilityRole="alert" size={14} color={c.like} style={style}>
      {children}
    </Body>
  );
}

/* ---------- surfaces ---------- */

/** A sheet of good paper: surface colour, a faint ink border, a soft shadow. `ruled` draws writing lines. */
export function Card({ children, style, ruled, padded = true, testID }: { children?: ReactNode; style?: StyleProp<ViewStyle>; ruled?: boolean; padded?: boolean; testID?: string }) {
  const c = useColors();
  return (
    <View
      testID={testID}
      style={[
        {
          backgroundColor: c.surface,
          borderRadius: c.radius,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: c.line,
          padding: padded ? 20 : 0,
          shadowColor: "#28200f",
          shadowOpacity: 0.12,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: 6 },
          elevation: 2,
        },
        style,
      ]}
    >
      {ruled && <RuledLines />}
      {children}
    </View>
  );
}

/** Faint ruled lines, like writing paper (website: .ruled). */
export function RuledLines({ gap = 30, top = 56 }: { gap?: number; top?: number }) {
  const c = useColors();
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: "hidden" }]}>
      {Array.from({ length: 40 }, (_, i) => (
        <View key={i} style={{ position: "absolute", left: 0, right: 0, top: top + i * gap, height: StyleSheet.hairlineWidth, backgroundColor: withAlpha(c.accent, 0.2) }} />
      ))}
    </View>
  );
}

/** A screen on paper, inside the safe area. Scrolls unless `scroll={false}`. */
export function Screen({
  children,
  scroll = true,
  edges = ["top"],
  contentStyle,
  header,
  testID,
}: {
  children: ReactNode;
  scroll?: boolean;
  edges?: Edge[];
  contentStyle?: StyleProp<ViewStyle>;
  header?: ReactNode;
  testID?: string;
}) {
  const c = useColors();
  return (
    <SafeAreaView testID={testID} edges={edges} style={{ flex: 1, backgroundColor: c.bg }}>
      {header}
      {scroll ? (
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[{ padding: 20, paddingBottom: 48, gap: 20 }, contentStyle]}>
          {children}
        </ScrollView>
      ) : (
        <View style={[{ flex: 1 }, contentStyle]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

export function Divider({ dashed, style }: { dashed?: boolean; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  return <View style={[{ borderTopWidth: 1, borderColor: c.line, borderStyle: dashed ? "dashed" : "solid" }, style]} />;
}

/* ---------- controls ---------- */

type ButtonProps = {
  title: string;
  onPress?: () => void;
  variant?: "primary" | "ghost" | "link";
  disabled?: boolean;
  busy?: boolean;
  /** Shown instead of the title while busy, e.g. "Saving…". */
  busyTitle?: string;
  icon?: ReactNode;
  iconRight?: ReactNode;
  size?: "md" | "lg" | "sm";
  style?: StyleProp<ViewStyle>;
  testID?: string;
  accessibilityLabel?: string;
  color?: string;
};

export function Button({ title, onPress, variant = "primary", disabled, busy, busyTitle, icon, iconRight, size = "md", style, testID, accessibilityLabel, color }: ButtonProps) {
  const c = useColors();
  const off = disabled || busy;
  const primary = variant === "primary";
  const link = variant === "link";
  const fg = color ?? (primary ? c.accentText : link ? c.accent : c.text);
  const pad = size === "lg" ? 17 : size === "sm" ? 9 : 14;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: !!off, busy: !!busy }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [
        link
          ? { paddingVertical: 6 }
          : {
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              paddingVertical: pad,
              paddingHorizontal: size === "sm" ? 14 : 20,
              borderRadius: c.radius,
              backgroundColor: primary ? c.accent : "transparent",
              borderWidth: primary ? 0 : 1.5,
              borderColor: c.line,
            },
        primary && !off && { shadowColor: c.accent, shadowOpacity: 0.35, shadowRadius: 0, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
        { opacity: off ? 0.45 : pressed ? 0.8 : 1, transform: [{ scale: pressed && !link ? 0.98 : 1 }] },
        style,
      ]}
    >
      {icon}
      {busy && !busyTitle ? <ActivityIndicator color={fg} /> : null}
      <Text style={{ fontFamily: link ? fonts.bodySemi : fonts.bodySemi, fontSize: size === "lg" ? 17 : size === "sm" ? 14 : 15, color: fg, textDecorationLine: link ? "underline" : "none" }}>
        {busy && busyTitle ? busyTitle : title}
      </Text>
      {iconRight}
    </Pressable>
  );
}

/** A text field on paper. */
export const Field = forwardRef<TextInputInstance, TextInputProps & { prefix?: string }>(function Field({ style, prefix, ...props }, ref) {
  const c = useColors();
  const input = (
    <TextInput
      ref={ref}
      placeholderTextColor={c.muted}
      {...props}
      style={[
        {
          fontFamily: fonts.body,
          fontSize: 16,
          color: c.text,
          backgroundColor: c.surface,
          borderWidth: 1.5,
          borderColor: c.line,
          borderRadius: c.radius,
          paddingHorizontal: 14,
          paddingVertical: 12,
          paddingLeft: prefix ? 30 : 14,
          // Lets fields share a row (date of birth); on the web an input otherwise keeps its default width.
          minWidth: 0,
          textAlignVertical: props.multiline ? "top" : "center",
        },
        style,
      ]}
    />
  );
  if (!prefix) return input;
  return (
    <View style={{ justifyContent: "center" }}>
      <Text style={{ position: "absolute", left: 14, zIndex: 1, fontFamily: fonts.body, fontSize: 16, color: c.muted }}>{prefix}</Text>
      {input}
    </View>
  );
});

/** A label above a field. */
export function Label({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", marginBottom: 8 }}>
      <Body weight="bold" size={14}>
        {children}
      </Body>
      {right}
    </View>
  );
}

/** Three-way choice, like the website's radio cards. */
export function Choice<T extends string>({
  legend,
  options,
  value,
  onChange,
  testID,
}: {
  legend?: string;
  options: [T, string][];
  value: T | null;
  onChange: (v: T) => void;
  testID?: string;
}) {
  const c = useColors();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={legend} testID={testID}>
      {legend && <Label>{legend}</Label>}
      <View style={{ flexDirection: "row", gap: 8 }}>
        {options.map(([v, label]) => {
          const on = value === v;
          return (
            <Pressable
              key={v}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={label}
              onPress={() => onChange(v)}
              style={{
                flex: 1,
                paddingVertical: 13,
                paddingHorizontal: 6,
                borderRadius: c.radius,
                borderWidth: 1.5,
                borderColor: on ? c.accent : c.line,
                backgroundColor: on ? c.tint : c.surface,
                alignItems: "center",
              }}
            >
              <Body weight="semi" size={14} color={on ? c.accent : c.text} style={{ textAlign: "center" }}>
                {label}
              </Body>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** A small rounded tag. */
export function Chip({ children, onPress, testID }: { children: ReactNode; onPress?: () => void; testID?: string }) {
  const c = useColors();
  return (
    <Pressable
      testID={testID}
      accessibilityRole={onPress ? "button" : undefined}
      onPress={onPress}
      style={({ pressed }) => ({ borderWidth: 1, borderColor: c.line, borderRadius: c.radius, paddingVertical: 7, paddingHorizontal: 11, opacity: pressed ? 0.7 : 1, backgroundColor: c.surface })}
    >
      <Body size={13}>{children}</Body>
    </Pressable>
  );
}

export function Spinner({ label }: { label?: string }) {
  const c = useColors();
  return <ActivityIndicator color={c.accent} size="large" accessibilityLabel={label} />;
}

/** A centred card for the simple states of a screen (website: Room → Panel). */
export function Panel({ children, testID }: { children: ReactNode; testID?: string }) {
  return (
    <Card testID={testID} style={{ alignItems: "stretch", gap: 18, paddingVertical: 28 }}>
      {children}
    </Card>
  );
}
