/*
 * A seat at the table: an envelope addressed by hand, with the person's portrait as the stamp and a
 * postmark over it (website: three/Scenes.tsx → useSeatTexture, drawn here in SVG instead of a canvas).
 * An empty seat is a pencilled outline. Drawn in a 320 × 220 box.
 */
import { memo, useId } from "react";
import Svg, { ClipPath, Circle, Defs, G, Line, Path, Rect, Text as SvgText } from "react-native-svg";
import { fonts } from "@/theme/tokens";
import { PortraitArt } from "./Portrait";

export const ENVELOPE_RATIO = 220 / 320;

const PAPER = "#fbf8f1";
const INK = "#22303c";

function wavyLines(sx: number, sy: number) {
  return [-10, 0, 10]
    .map((dy) =>
      Array.from({ length: 41 }, (_, k) => `${k === 0 ? "M" : "L"}${(sx - 40 + k * 2.2).toFixed(1)} ${(sy + 44 + dy + Math.sin(k * 0.6) * 3).toFixed(1)}`).join(" "),
    )
    .join(" ");
}

export const SeatEnvelope = memo(function SeatEnvelope({
  width,
  filled,
  you,
  name,
  seed,
  ink,
  accent,
  love,
}: {
  width: number;
  filled: boolean;
  you: boolean;
  name: string;
  seed: number;
  ink: string;
  accent: string;
  love: string;
}) {
  const clip = `stamp${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const x = 10, y = 10, w = 300, h = 200;
  const height = width * ENVELOPE_RATIO;

  if (!filled) {
    return (
      <Svg width={width} height={height} viewBox="0 0 320 220">
        <Rect x={x} y={y} width={w} height={h} rx={6} fill="rgba(251,248,241,0.35)" stroke="rgba(34,48,60,0.28)" strokeWidth={3} strokeDasharray="10 8" />
        <Path d={`M${x} ${y} L160 ${y + h * 0.52} L${x + w} ${y}`} fill="none" stroke="rgba(34,48,60,0.28)" strokeWidth={3} strokeDasharray="10 8" />
      </Svg>
    );
  }

  const sx = x + w - 86, sy = y + 16, sw = 66, sh = 80;
  const perforation: [number, number][] = [];
  for (let i = 0; i <= 8; i++) perforation.push([sx + (i * sw) / 8, sy], [sx + (i * sw) / 8, sy + sh], [sx, sy + (i * sh) / 8], [sx + sw, sy + (i * sh) / 8]);

  return (
    <Svg width={width} height={height} viewBox="0 0 320 220">
      <Defs>
        <ClipPath id={clip}>
          <Rect x={sx + 5} y={sy + 5} width={sw - 10} height={sh - 10} />
        </ClipPath>
      </Defs>
      {/* a soft shadow under the paper */}
      <Rect x={x + 2} y={y + 6} width={w - 4} height={h} rx={6} fill="rgba(40,30,15,0.16)" />
      <Rect x={x} y={y} width={w} height={h} rx={5} fill={PAPER} />
      {you && <Rect x={x + 2.5} y={y + 2.5} width={w - 5} height={h - 5} rx={4} fill="none" stroke={ink} strokeWidth={5} />}
      {/* folds */}
      <Path d={`M${x} ${y + h} L${x + w * 0.4} ${y + h * 0.45} M${x + w} ${y + h} L${x + w * 0.6} ${y + h * 0.45}`} stroke="rgba(34,48,60,0.13)" strokeWidth={2} />
      {/* the stamp: a portrait with a perforated edge */}
      <Rect x={sx} y={sy} width={sw} height={sh} fill="#ffffff" />
      <G clipPath={`url(#${clip})`}>
        <G transform={`translate(${sx + 5} ${sy + 5}) scale(${(sw - 10) / 200})`}>
          <PortraitArt seed={seed} accent={accent} love={love} />
        </G>
      </G>
      {perforation.map(([px, py], i) => (
        <Circle key={i} cx={px} cy={py} r={3} fill={PAPER} />
      ))}
      {/* postmark */}
      <G opacity={0.7}>
        <Circle cx={sx - 6} cy={sy + 44} r={30} fill="none" stroke={ink} strokeWidth={2.5} />
        <Path d={wavyLines(sx, sy)} fill="none" stroke={ink} strokeWidth={2.5} />
      </G>
      {/* handwritten address */}
      <SvgText x={x + 26} y={y + h - 52} fontFamily={fonts.hand} fontSize={44} fill={INK}>
        {you ? "you" : name}
      </SvgText>
      {[h - 40, h - 18].map((ly) => (
        <Line key={ly} x1={x + 24} y1={y + ly} x2={x + w * 0.62} y2={y + ly} stroke="rgba(34,48,60,0.22)" strokeWidth={1.5} />
      ))}
    </Svg>
  );
});
