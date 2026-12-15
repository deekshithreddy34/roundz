/*
 * Illustrated people, drawn in SVG from a seed (website: components/Art.tsx → Portrait). No real people:
 * these are only decoration for the table scene. Drawn in a 200 × 250 box.
 */
import { Circle, Ellipse, G, Path, Rect } from "react-native-svg";

const SKIN = ["#f7d7bf", "#ebb994", "#cf9670", "#a56d4c", "#73492f"];
const HAIR = ["#2b1d24", "#5b3a26", "#8c5b3a", "#c98a45", "#3a2b4d"];
const BG = ["#e2e0d8", "#f4e6c4", "#dfe8dc", "#e3e2ee"];
type HairStyle = "short" | "bun" | "curly" | "long" | "wavy";
const STYLES: HairStyle[] = ["long", "short", "bun", "curly", "wavy"];

/** Mixes two "#rrggbb" colours; t = 0 gives a, 1 gives b. */
export function mix(a: string, b: string, t: number) {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return `#${x.map((v, i) => Math.round(v + (y[i]! - v) * t).toString(16).padStart(2, "0")).join("")}`;
}

export function PortraitArt({ seed = 0, accent, love }: { seed?: number; accent: string; love: string }) {
  const shirts = [accent, "#7ea9de", "#f0b54a", "#6db38b", "#9b85e0", mix(love, "#ffad6b", 0.45)];
  const skin = SKIN[seed % SKIN.length]!;
  const hair = HAIR[(seed * 3 + 1) % HAIR.length]!;
  const shirt = shirts[(seed * 7 + 2) % shirts.length]!;
  const bg = BG[(seed * 5 + 3) % BG.length]!;
  const style = STYLES[(seed * 2 + Math.floor(seed / 3)) % STYLES.length]!;
  return (
    <G>
      <Rect x="0" y="0" width="200" height="250" fill={bg} />
      <Circle cx="160" cy="40" r="46" fill="#fff" opacity={0.35} />
      <Circle cx="30" cy="200" r="34" fill="#fff" opacity={0.25} />
      {style === "long" && <Path d="M52 112c0-38 22-60 48-60s48 22 48 60v62c-14 8-30 10-48 10s-34-2-48-10Z" fill={hair} />}
      {style === "wavy" && <Path d="M54 110c0-36 20-58 46-58s46 22 46 58c4 18 8 34 0 50-10 8-26 6-30-4H84c-4 10-20 12-30 4-8-16-4-32 0-50Z" fill={hair} />}
      <Path d="M26 250c4-46 34-70 74-70s70 24 74 70Z" fill={shirt} />
      <Path d="M86 176c4 10 24 10 28 0" stroke="#fff" strokeOpacity={0.35} strokeWidth="4" fill="none" strokeLinecap="round" />
      <Rect x="88" y="140" width="24" height="40" rx="11" fill={skin} />
      <Rect x="88" y="140" width="24" height="16" rx="8" fill="#000" opacity={0.07} />
      <Ellipse cx="100" cy="110" rx="37" ry="43" fill={skin} />
      {style === "short" && <Path d="M62 108c-4-34 16-52 40-52 26 0 42 18 36 50-6-14-22-24-42-22-14 2-26 10-34 24Z" fill={hair} />}
      {style === "bun" && (
        <>
          <Circle cx="100" cy="56" r="17" fill={hair} />
          <Path d="M63 104c0-28 16-44 37-44s37 16 37 44c-10-18-24-26-37-26s-27 8-37 26Z" fill={hair} />
        </>
      )}
      {style === "curly" &&
        [[70, 86], [80, 72], [94, 64], [108, 64], [122, 72], [132, 86], [64, 100], [136, 100]].map(([x, y]) => <Circle key={`${x}-${y}`} cx={x} cy={y} r="13" fill={hair} />)}
      {(style === "long" || style === "wavy") && <Path d="M63 106c2-30 18-46 40-46 20 0 34 14 35 40-14-4-30-14-38-28-6 16-20 28-37 34Z" fill={hair} />}
      <Path d="M83 113q5-5 10 0M107 113q5-5 10 0" stroke="#2b1d24" strokeWidth="2.6" fill="none" strokeLinecap="round" />
      <Path d="M92 128q8 7 16 0" stroke="#2b1d24" strokeWidth="2.6" fill="none" strokeLinecap="round" />
      <Circle cx="80" cy="124" r="6" fill="#ff7a8a" opacity={0.28} />
      <Circle cx="120" cy="124" r="6" fill="#ff7a8a" opacity={0.28} />
    </G>
  );
}
