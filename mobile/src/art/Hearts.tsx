/*
 * The match celebration and the spinning heart (website: three/Scenes.tsx → HeartBurst, HeartSpin, and
 * Art.tsx → HeartRain). All of them do nothing with Reduce Motion on.
 */
import { useEffect, useId, useMemo } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withTiming } from "react-native-reanimated";
import Svg, { Defs, Ellipse, Path, RadialGradient, Stop } from "react-native-svg";
import { HeartPath } from "@/components/Icons";
import { useColors } from "@/theme/ThemeProvider";
import { GlossySeal } from "./GlossySeal";
import { mix } from "./Portrait";

function HeartShape({ size, color }: { size: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d={HeartPath} fill={color} />
      <Ellipse cx={8} cy={8.4} rx={2.2} ry={1.2} fill="#ffffff" opacity={0.35} transform="rotate(-30 8 8.4)" />
    </Svg>
  );
}

/* ---------- burst ---------- */

type Part = { vx: number; vy: number; vz: number; spin: number; s: number; color: string };

function BurstHeart({ p, t, unit, cx, cy }: { p: Part; t: { value: number }; unit: number; cx: number; cy: number }) {
  const size = 34;
  const style = useAnimatedStyle(() => {
    const tt = Math.max(0, t.value - 1.15);
    const life = tt === 0 ? 0 : Math.max(0, 1 - tt / 2.8);
    const x = p.vx * tt * unit;
    const y = -(p.vy * tt - 2.2 * tt * tt) * unit;
    const s = p.s * life * (1 + p.vz * tt * 0.12);
    return {
      opacity: life > 0 ? 1 : 0,
      transform: [{ translateX: cx - size / 2 + x }, { translateY: cy - size / 2 + y }, { rotate: `${p.spin * tt}rad` }, { scale: s }],
    };
  });
  return (
    <Animated.View style={[{ position: "absolute", left: 0, top: 0 }, style]}>
      <HeartShape size={size} color={p.color} />
    </Animated.View>
  );
}

/**
 * The match: a wax seal springs in, pumps twice, pops, and a burst of hearts flies out of it and falls
 * away. Lays itself over the whole screen and never takes touches.
 */
export function HeartBurst() {
  const c = useColors();
  const reduced = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const t = useSharedValue(0);
  const love2 = mix(c.like, "#ffad6b", 0.45);
  const soft = mix(c.like, "#ffffff", 0.65);

  const parts = useMemo<Part[]>(
    () =>
      Array.from({ length: 40 }, (_, i) => {
        const a = Math.random() * Math.PI * 2;
        const up = Math.random() * 2 - 0.4;
        const sp = 3 + Math.random() * 4;
        return {
          vx: Math.cos(a) * sp,
          vy: up * sp * 0.8 + 2,
          vz: Math.sin(a) * sp * 0.4 + 1,
          spin: (Math.random() - 0.5) * 8,
          s: 0.45 + Math.random() * 0.6,
          color: i % 3 === 0 ? love2 : i % 3 === 1 ? c.like : soft,
        };
      }),
    [c.like, love2, soft],
  );

  useEffect(() => {
    if (reduced) return;
    t.value = withTiming(4.2, { duration: 4200, easing: Easing.linear });
    return () => cancelAnimation(t);
  }, [reduced, t]);

  const sealSize = Math.min(width, height) * 0.42;
  const cx = width / 2;
  const cy = height * 0.42;
  const unit = Math.min(width, height) / 7;

  const seal = useAnimatedStyle(() => {
    const v = t.value;
    const k = Math.min(1, v / 0.55);
    const grow = 1 - Math.pow(1 - k, 3);
    const pump = 1 + (v > 0.55 && v < 1.15 ? Math.max(0, Math.sin((v - 0.55) * 11)) * 0.12 : 0);
    const pop = v < 1.15 ? 1 : Math.max(0, 1 - (v - 1.15) / 0.18);
    const s = (1 + (1 - grow) * 1.6) * Math.min(1, v / 0.12) * pump * (v < 1.15 ? 1 : 1 + (1 - pop) * 0.4) * pop;
    return { opacity: pop, transform: [{ scale: s }] };
  });

  if (reduced) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} accessible={false} importantForAccessibility="no-hide-descendants">
      <Animated.View style={[{ position: "absolute", left: cx - sealSize / 2, top: cy - sealSize / 2 }, seal]}>
        <GlossySeal size={sealSize} color={c.like} />
      </Animated.View>
      {parts.map((p, i) => (
        <BurstHeart key={i} p={p} t={t} unit={unit} cx={cx} cy={cy} />
      ))}
    </View>
  );
}

/* ---------- rain ---------- */

function Drop({ i, height, width, colors }: { i: number; height: number; width: number; colors: string[] }) {
  const p = useSharedValue(0);
  const size = 14 + ((i * 13) % 22);
  const delay = (i % 8) * 250;
  const dur = 3200 + (i % 5) * 600;
  const spin = i % 2 ? 220 : -200;
  useEffect(() => {
    p.value = withDelay(delay, withTiming(1, { duration: dur, easing: Easing.linear }));
    return () => cancelAnimation(p);
  }, [p, delay, dur]);
  const style = useAnimatedStyle(() => ({
    opacity: p.value === 0 ? 0 : Math.min(1, p.value / 0.1) * (p.value >= 1 ? 0 : 0.95),
    transform: [{ translateY: -0.1 * height + p.value * 1.2 * height }, { rotate: `${p.value * spin}deg` }],
  }));
  return (
    <Animated.View style={[{ position: "absolute", top: 0, left: (((i * 37) % 100) / 100) * width }, style]}>
      <HeartShape size={size} color={colors[i % 3]!} />
    </Animated.View>
  );
}

/** Hearts drifting down the screen for the match moment. */
export function HeartRain({ count = 22 }: { count?: number }) {
  const c = useColors();
  const reduced = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const colors = useMemo(() => [mix(c.like, "#ffad6b", 0.45), c.like, mix(c.like, "#ffffff", 0.7)], [c.like]);
  if (reduced) return null;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: "hidden" }]} accessible={false} importantForAccessibility="no-hide-descendants">
      {Array.from({ length: count }, (_, i) => (
        <Drop key={i} i={i} width={width} height={height} colors={colors} />
      ))}
    </View>
  );
}

/* ---------- spinning heart ---------- */

/** A glossy heart turning on the spot and bobbing, for the empty Letters page. */
export function HeartSpin({ size = 96 }: { size?: number }) {
  const c = useColors();
  const reduced = useReducedMotion();
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const t = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    t.value = withRepeat(withTiming(Math.PI * 2, { duration: 7000, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(t);
  }, [reduced, t]);
  const style = useAnimatedStyle(() => {
    // Turning about the vertical axis: the heart narrows and widens; the back is a shade darker.
    const turn = Math.cos(t.value);
    return {
      transform: [{ translateY: Math.sin(t.value * 2) * 6 }, { perspective: 600 }, { rotateY: `${(t.value * 180) / Math.PI}deg` }],
      opacity: 0.88 + 0.12 * Math.abs(turn),
    };
  });
  return (
    <Animated.View style={[{ width: size, height: size }, style]} accessible={false}>
      <Svg width={size} height={size} viewBox="0 0 24 24">
        <Defs>
          <RadialGradient id={`g${id}`} cx="35%" cy="30%" r="80%">
            <Stop offset="0" stopColor={mix(c.like, "#ffffff", 0.45)} />
            <Stop offset="0.5" stopColor={c.like} />
            <Stop offset="1" stopColor={mix(c.like, "#3a0614", 0.4)} />
          </RadialGradient>
        </Defs>
        <Path d={HeartPath} fill={`url(#g${id})`} />
        <Ellipse cx={8} cy={8.2} rx={2.6} ry={1.3} fill="#ffffff" opacity={0.45} transform="rotate(-30 8 8.2)" />
      </Svg>
    </Animated.View>
  );
}
