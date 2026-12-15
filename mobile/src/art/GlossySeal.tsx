/*
 * The big wax seal of the table scene and the match burst (website: three/Scenes.tsx → WaxSeal3D):
 * a slightly irregular puddle of wax, the ring left by the stamp, and a raised heart, lit from the top left.
 */
import { memo, useId } from "react";
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, RadialGradient, Stop } from "react-native-svg";
import { HeartPath } from "@/components/Icons";
import { mix } from "./Portrait";

/** The wax outline, like the website's: a circle with three gentle ripples. Radius 1 at the centre 0,0. */
function blob(scale: number) {
  const N = 96;
  let d = "";
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2;
    const r = (1 + Math.sin(a * 5 + 0.7) * 0.045 + Math.sin(a * 11 + 2.1) * 0.03 + Math.sin(a * 23) * 0.012) * scale;
    d += `${i === 0 ? "M" : "L"}${(Math.cos(a) * r).toFixed(2)} ${(Math.sin(a) * r).toFixed(2)} `;
  }
  return `${d}Z`;
}

const OUTER = blob(46);
const RIM = blob(42);

export const GlossySeal = memo(function GlossySeal({ size, color }: { size: number; color: string }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const light = mix(color, "#ffffff", 0.38);
  const dark = mix(color, "#3a0614", 0.45);
  return (
    <Svg width={size} height={size} viewBox="-50 -50 100 100">
      <Defs>
        <RadialGradient id={`w${id}`} cx="38%" cy="30%" r="75%">
          <Stop offset="0" stopColor={light} />
          <Stop offset="0.5" stopColor={color} />
          <Stop offset="1" stopColor={dark} />
        </RadialGradient>
        <LinearGradient id={`h${id}`} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={mix(color, "#ffffff", 0.22)} />
          <Stop offset="1" stopColor={mix(color, "#3a0614", 0.3)} />
        </LinearGradient>
      </Defs>
      {/* the wax, with a darker lip at the edge */}
      <Path d={OUTER} fill={dark} transform="translate(1.2 2)" />
      <Path d={OUTER} fill={`url(#w${id})`} />
      <Path d={RIM} fill="none" stroke={mix(color, "#3a0614", 0.25)} strokeOpacity={0.45} strokeWidth={1.4} />
      {/* the ring pressed by the stamp: a shadowed groove with a lit edge */}
      <Circle r={31} fill="none" stroke={dark} strokeOpacity={0.55} strokeWidth={3} />
      <Circle r={32.6} fill="none" stroke={light} strokeOpacity={0.55} strokeWidth={1.2} />
      {/* the raised heart */}
      <G transform="translate(-19.5 -19) scale(1.62)">
        <Path d={HeartPath} fill={dark} transform="translate(0.7 0.9)" opacity={0.7} />
        <Path d={HeartPath} fill={`url(#h${id})`} />
        <Path d={HeartPath} fill="none" stroke={light} strokeOpacity={0.6} strokeWidth={0.6} />
      </G>
      {/* gloss */}
      <Ellipse cx={-17} cy={-24} rx={14} ry={6} fill="#ffffff" opacity={0.28} transform="rotate(-28 -17 -24)" />
      <Ellipse cx={-27} cy={-11} rx={3} ry={2} fill="#ffffff" opacity={0.35} />
    </Svg>
  );
});
