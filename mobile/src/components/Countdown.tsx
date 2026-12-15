import { View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { useNow } from "@/lib/clock";
import { countdownParts, mmss } from "@/lib/format";
import { useColors } from "@/theme/ThemeProvider";
import { Card, Display, Mono } from "./ui";

/** Days : hours : mins : secs to a session, by the server's clock, or "Live now" while it runs (website: Countdown). */
export function Countdown({ startsAt, endsAt, size = "md", now: nowProp }: { startsAt: string; endsAt: string; size?: "md" | "lg"; now?: number }) {
  const c = useColors();
  const ticking = useNow(1000);
  const now = nowProp ?? ticking;
  const start = new Date(startsAt).getTime();
  const end = new Date(endsAt).getTime();

  if (now >= start && now < end) {
    return (
      <View
        accessibilityRole="text"
        style={{ alignSelf: "center", flexDirection: "row", alignItems: "center", gap: 8, borderWidth: 1, borderColor: c.accent, backgroundColor: c.tint, borderRadius: 4, paddingHorizontal: 14, paddingVertical: 8 }}
      >
        <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: c.accent }} />
        <Mono color={c.accent} size={11}>
          Live now
        </Mono>
      </View>
    );
  }

  const p = countdownParts(start - now);
  const cells: [number, string][] = [
    [p.days, "Days"],
    [p.hours, "Hours"],
    [p.minutes, "Mins"],
    [p.seconds, "Secs"],
  ];
  const big = size === "lg";
  const label = `${p.days} days, ${p.hours} hours, ${p.minutes} minutes and ${p.seconds} seconds until the session`;
  return (
    <View accessible accessibilityLabel={label} testID="countdown" style={{ flexDirection: "row", justifyContent: "center", gap: 6 }}>
      {cells.map(([value, name], i) => (
        <View key={name} style={{ flexDirection: "row", alignItems: "flex-start", gap: 6 }}>
          <View style={{ alignItems: "center" }}>
            <Card padded={false} style={{ width: big ? 66 : 54, height: big ? 74 : 58, alignItems: "center", justifyContent: "center" }}>
              <Display size={big ? 36 : 26} testID={`countdown-${name.toLowerCase()}`}>
                {String(value).padStart(2, "0")}
              </Display>
            </Card>
            <Mono size={9} style={{ marginTop: 6 }}>
              {name}
            </Mono>
          </View>
          {i < cells.length - 1 && (
            <Display size={big ? 28 : 20} color={c.line} style={{ paddingTop: big ? 20 : 14 }}>
              :
            </Display>
          )}
        </View>
      ))}
    </View>
  );
}

/** A ring timer with the time left in the middle. Turns wax-pink in the last ten seconds. */
export function TimerRing({ endsAt, stageMs, now, size = 72 }: { endsAt: string; stageMs: number; now: number; size?: number }) {
  const c = useColors();
  const left = new Date(endsAt).getTime() - now;
  const urgent = left < 10_000;
  const stroke = size > 64 ? 6 : 5;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const frac = Math.max(0, Math.min(1, left / stageMs));
  const color = urgent ? c.like : c.accent;
  return (
    <View
      accessible
      accessibilityRole="timer"
      accessibilityLabel={`${Math.max(0, Math.ceil(left / 1000))} seconds left`}
      style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}
    >
      <Svg width={size} height={size} style={{ position: "absolute", transform: [{ rotate: "-90deg" }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={c.line} strokeWidth={stroke} fill="none" />
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} fill="none" strokeDasharray={`${circ} ${circ}`} strokeDashoffset={circ * (1 - frac)} strokeLinecap="round" />
      </Svg>
      <Mono size={size > 64 ? 15 : 12} upper={false} color={urgent ? c.like : c.text} testID="timer-text">
        {mmss(left)}
      </Mono>
    </View>
  );
}
