/**
 * Entry points for the 3D scenes. Each one:
 *  - downloads Three.js only when first shown (React.lazy),
 *  - takes its colours from the weekly theme,
 *  - stops rendering while scrolled off screen,
 *  - shows a flat fallback when WebGL isn't available.
 */
import { lazy, Suspense, useMemo, useRef, type ReactNode } from "react";
import { useInView } from "motion/react";
import { useSessionTheme } from "../../theme";

const RoomSceneLazy = lazy(() => import("./Scenes"));
const HeartBurstLazy = lazy(() => import("./Scenes").then((m) => ({ default: m.HeartBurst })));
const HeartSpinLazy = lazy(() => import("./Scenes").then((m) => ({ default: m.HeartSpin })));

let webgl: boolean | null = null;
export function hasWebGL() {
  if (webgl !== null) return webgl;
  try {
    const c = document.createElement("canvas");
    webgl = !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    webgl = false;
  }
  return webgl;
}

/** Mixes two hex colours. Used for the accent's warm partner, matching --accent-2 in CSS. */
function mix(a: string, b: string, t: number) {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return `#${x.map((v, i) => Math.round(v + (y[i]! - v) * t).toString(16).padStart(2, "0")).join("")}`;
}

export function useThemeColors() {
  const { theme } = useSessionTheme();
  const accent = theme?.tokens.accent ?? "#17151c";
  // Hearts always wear the love colour, whatever the week's brand colour is.
  const love = theme?.tokens.like ?? "#ff3b6b";
  return useMemo(() => ({ accent, love, love2: mix(love, "#ffad6b", 0.45) }), [accent, love]);
}

function Frame({ children, fallback, className }: { children: (active: boolean) => ReactNode; fallback: ReactNode; className: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { margin: "100px" });
  return (
    <div ref={ref} className={className}>
      {hasWebGL() ? <Suspense fallback={fallback}>{children(inView)}</Suspense> : fallback}
    </div>
  );
}

export function RoomScene3D({ filled, pairs, you, fallback, className = "" }: { filled?: number; pairs?: number; you?: boolean; fallback: ReactNode; className?: string }) {
  const { accent, love } = useThemeColors();
  return (
    <Frame className={className} fallback={fallback}>
      {(active) => <RoomSceneLazy color={accent} heart={love} filled={filled} pairs={pairs} you={you} active={active} />}
    </Frame>
  );
}

export function HeartBurst3D({ className = "", fallback = null }: { className?: string; fallback?: ReactNode }) {
  const { love, love2 } = useThemeColors();
  return (
    <Frame className={className} fallback={fallback}>
      {() => <HeartBurstLazy color={love} color2={love2} />}
    </Frame>
  );
}

export function HeartSpin3D({ className = "", fallback = null }: { className?: string; fallback?: ReactNode }) {
  const { love } = useThemeColors();
  return (
    <Frame className={className} fallback={fallback}>
      {() => <HeartSpinLazy color={love} />}
    </Frame>
  );
}

/** Warm the 3D bundle in the background, e.g. when a round starts, so the match burst is instant. */
export function preload3D() {
  if (hasWebGL()) import("./Scenes");
}
