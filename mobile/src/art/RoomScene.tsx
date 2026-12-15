/*
 * The table (website: three/Scenes.tsx → RoomScene). Ten envelopes sit around a round table that turns
 * slowly; a wax seal floats over the middle with a heartbeat; dashed threads run between people who are
 * writing to each other; a few sparkles twinkle. Seen from the front and above, like the website's camera.
 *
 * Drawn with SVG and moved by Reanimated on the UI thread: one clock drives everything. With Reduce Motion
 * the table stands still.
 */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { View, type LayoutChangeEvent } from "react-native";
import Animated, { cancelAnimation, Easing, useAnimatedProps, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming, type SharedValue } from "react-native-reanimated";
import Svg, { Defs, Ellipse, Path, RadialGradient, Stop } from "react-native-svg";
import { useColors } from "@/theme/ThemeProvider";
import { GlossySeal } from "./GlossySeal";
import { ENVELOPE_RATIO, SeatEnvelope } from "./SeatEnvelope";

const SEATS = 10;
const NAMES = ["you", "Ananya", "Kabir", "Meera", "Arjun", "Tara", "Dev", "Zoya", "Neel", "Riya"];
/** The table turns 0.06 rad/s, like the website. One full turn is the clock's loop, so it never jumps. */
const SPIN = 0.06;
const LOOP = (Math.PI * 2) / SPIN;

const AnimatedPath = Animated.createAnimatedComponent(Path);

type Geo = { cx: number; cy: number; R: number; k: number; envW: number; envH: number };

/** Where seat i is now: its point on the table, and how near the front it is (0 back … 1 front). */
function seatAt(i: number, t: number, g: Geo) {
  "worklet";
  const a = (i / SEATS) * Math.PI * 2 + Math.PI / 2 + t * SPIN;
  const s = Math.sin(a);
  return { x: g.cx + Math.cos(a) * g.R, y: g.cy + s * g.R * g.k, depth: (s + 1) / 2 };
}

function useClock(reduced: boolean) {
  const t = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    t.value = withRepeat(withTiming(LOOP, { duration: LOOP * 1000, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(t);
  }, [reduced, t]);
  return t;
}

function Seat({ i, t, g, filled, you, ink, accent, love }: { i: number; t: SharedValue<number>; g: Geo; filled: boolean; you: boolean; ink: string; accent: string; love: string }) {
  const ringH = g.envW * 0.16;
  const boxH = g.envH + ringH + 8;
  const place = useAnimatedStyle(() => {
    const p = seatAt(i, t.value, g);
    const scale = 0.7 + 0.38 * p.depth;
    return {
      zIndex: Math.round(10 + p.depth * 80),
      // Scaling happens about the box's centre; place it so the ring (at the bottom) lands on the seat's point.
      transform: [{ translateX: p.x - g.envW / 2 }, { translateY: p.y - boxH / 2 - (boxH / 2 - ringH / 2) * scale }, { scale }],
    };
  });
  const float = useAnimatedStyle(() => ({ transform: [{ translateY: Math.sin(t.value * 1.8 + i * 1.3) * 5 - 6 }] }));
  return (
    <Animated.View style={[{ position: "absolute", left: 0, top: 0, width: g.envW, height: boxH, alignItems: "center" }, place]}>
      <Animated.View style={float}>
        <SeatEnvelope width={g.envW} filled={filled} you={you} name={NAMES[i % NAMES.length]!} seed={i * 7 + 3} ink={ink} accent={accent} love={love} />
      </Animated.View>
      {/* the seat's ring on the table */}
      <View
        style={{
          position: "absolute",
          bottom: 0,
          width: g.envW * 0.42,
          height: ringH,
          borderRadius: g.envW,
          borderWidth: 3,
          borderColor: filled ? "rgba(255,255,255,0.75)" : "rgba(0,0,0,0.08)",
        }}
      />
    </Animated.View>
  );
}

function Thread({ a, b, t, g, color }: { a: number; b: number; t: SharedValue<number>; g: Geo; color: string }) {
  const props = useAnimatedProps(() => {
    const pa = seatAt(a, t.value, g);
    const pb = seatAt(b, t.value, g);
    const lift = g.envH * 0.35;
    const ax = pa.x, ay = pa.y - lift * (0.7 + 0.38 * pa.depth);
    const bx = pb.x, by = pb.y - lift * (0.7 + 0.38 * pb.depth);
    const mx = g.cx + (pa.x - g.cx + pb.x - g.cx) * 0.25;
    const my = g.cy + (pa.y - g.cy + pb.y - g.cy) * 0.25 - g.R * 0.55;
    return { d: `M${ax} ${ay} Q${mx} ${my} ${bx} ${by}`, strokeDashoffset: -t.value * 16 };
  });
  return <AnimatedPath animatedProps={props} fill="none" stroke={color} strokeWidth={2.2} strokeDasharray="7 5" strokeLinecap="round" opacity={0.85} />;
}

function Sparkle({ x, y, r, phase, t, color }: { x: number; y: number; r: number; phase: number; t: SharedValue<number>; color: string }) {
  const style = useAnimatedStyle(() => ({ opacity: 0.08 + 0.4 * Math.max(0, Math.sin(t.value * 1.2 + phase)) }));
  return <Animated.View style={[{ position: "absolute", left: x - r, top: y - r, width: r * 2, height: r * 2, borderRadius: r, backgroundColor: color }, style]} />;
}

function Seal({ t, g, size, color }: { t: SharedValue<number>; g: Geo; size: number; color: string }) {
  const style = useAnimatedStyle(() => {
    const v = t.value;
    const b = v % 1.8;
    const pulse = b < 0.15 ? Math.sin((b / 0.15) * Math.PI) * 0.05 : b > 0.3 && b < 0.45 ? Math.sin(((b - 0.3) / 0.15) * Math.PI) * 0.035 : 0;
    return {
      transform: [
        { translateY: Math.sin(v * 1.2) * 7 },
        { perspective: 700 },
        { rotateY: `${Math.sin(v * 0.48) * 24}deg` },
        { rotateX: `${10 + Math.sin(v * 0.72) * 4}deg` },
        { scale: 1 + pulse },
      ],
    };
  });
  return (
    <Animated.View style={[{ position: "absolute", zIndex: 50, left: g.cx - size / 2, top: g.cy - size * 0.82 }, style]}>
      <GlossySeal size={size} color={color} />
    </Animated.View>
  );
}

/**
 * @param filled  how many seats are taken
 * @param pairs   how many pairs are writing to each other (threads between neighbours)
 * @param you     seat 0 is you, outlined in ink
 * @param children notes or labels laid over the scene
 */
export function RoomScene({ filled = 8, pairs = 3, you = false, height = 320, children }: { filled?: number; pairs?: number; you?: boolean; height?: number; children?: ReactNode }) {
  const c = useColors();
  const reduced = useReducedMotion();
  const t = useClock(reduced);
  const [width, setWidth] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setWidth(Math.round(e.nativeEvent.layout.width));

  const g = useMemo<Geo>(() => {
    const envW = Math.min(width * 0.19, 100);
    return { cx: width / 2, cy: height * 0.6, R: Math.min(width * 0.39, height * 0.95), k: 0.4, envW, envH: envW * ENVELOPE_RATIO };
  }, [width, height]);

  const sparkles = useMemo(
    () =>
      Array.from({ length: 26 }, (_, i) => {
        const r1 = Math.sin(i * 12.9898) * 43758.5453;
        const r2 = Math.sin(i * 78.233) * 12345.678;
        const fx = r1 - Math.floor(r1);
        const fy = r2 - Math.floor(r2);
        return { x: width * (0.04 + fx * 0.92), y: height * (0.04 + fy * 0.8), r: 1.2 + (i % 3) * 0.7, phase: i * 1.7 };
      }),
    [width, height],
  );

  const seatedPairs = Math.min(pairs, Math.floor((filled - (you ? 1 : 0)) / 2));
  const tableRx = g.R * 1.28;

  return (
    <View onLayout={onLayout} style={{ height, width: "100%" }} pointerEvents="box-none" accessible={false} importantForAccessibility="no-hide-descendants">
      {width > 0 && (
        <>
          <Svg width={width} height={height} style={{ position: "absolute", left: 0, top: 0 }}>
            <Defs>
              <RadialGradient id="tableShadow" cx="50%" cy="50%" r="50%">
                <Stop offset="0" stopColor={c.accent} stopOpacity={0.22} />
                <Stop offset="1" stopColor={c.accent} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Ellipse cx={g.cx} cy={g.cy + 10} rx={tableRx * 1.02} ry={tableRx * g.k * 1.1} fill="url(#tableShadow)" />
            <Ellipse cx={g.cx} cy={g.cy} rx={tableRx} ry={tableRx * g.k} fill="#fbf8f1" opacity={0.6} />
            <Ellipse cx={g.cx} cy={g.cy} rx={g.R} ry={g.R * g.k} fill="none" stroke={c.accent} strokeOpacity={0.35} strokeWidth={1.5} />
            {/* the seal's shadow on the table */}
            <Ellipse cx={g.cx} cy={g.cy - 2} rx={g.R * 0.32} ry={g.R * 0.08} fill={c.text} opacity={0.08} />
          </Svg>
          {sparkles.map((s, i) => (
            <Sparkle key={i} {...s} t={t} color={c.accent} />
          ))}
          <Svg width={width} height={height} style={{ position: "absolute", left: 0, top: 0, zIndex: 30 }} pointerEvents="none">
            {Array.from({ length: seatedPairs }, (_, p) => (
              <Thread key={p} a={p * 2 + (you ? 1 : 0)} b={p * 2 + (you ? 2 : 1)} t={t} g={g} color={c.like} />
            ))}
          </Svg>
          <Seal t={t} g={g} size={Math.min(width * 0.2, 96)} color={c.like} />
          {Array.from({ length: SEATS }, (_, i) => (
            <Seat key={i} i={i} t={t} g={g} filled={i < filled} you={you && i === 0} ink={c.accent} accent={c.accent} love={c.like} />
          ))}
          {children}
        </>
      )}
    </View>
  );
}

/** A handwritten note pinned over the scene ("sealed until you both write"). */
export function SceneNote({ children, style, rotate = 0 }: { children: ReactNode; style: object; rotate?: number }) {
  const c = useColors();
  return (
    <View
      style={[
        {
          position: "absolute",
          zIndex: 100,
          backgroundColor: c.surface,
          paddingHorizontal: 10,
          paddingVertical: 5,
          borderRadius: 3,
          flexDirection: "row",
          alignItems: "center",
          gap: 6,
          transform: [{ rotate: `${rotate}deg` }],
          shadowColor: "#28200f",
          shadowOpacity: 0.14,
          shadowRadius: 6,
          shadowOffset: { width: 0, height: 3 },
          elevation: 3,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}
