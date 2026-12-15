import { View } from "react-native";
import { useColors } from "@/theme/ThemeProvider";
import { Check } from "../Icons";
import { Body, Mono } from "../ui";

export const STEPS = ["Sign in", "About you", "Photos", "Review"] as const;

/** Progress across the invite request. `at` is the current step, 0-based (website: JoinCard → Stepper). */
export function Stepper({ at }: { at: number }) {
  const c = useColors();
  return (
    <View accessible accessibilityLabel={`Step ${at + 1} of ${STEPS.length}: ${STEPS[at]}`} style={{ flexDirection: "row", alignItems: "flex-start" }}>
      {STEPS.map((label, i) => {
        const done = i < at;
        const current = i === at;
        return (
          <View key={label} style={{ flexDirection: "row", alignItems: "flex-start", flex: i < STEPS.length - 1 ? 1 : 0 }}>
            <View style={{ alignItems: "center", gap: 6, width: 58 }}>
              <View
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: 3,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: done ? c.accent : current ? c.surface : "transparent",
                  borderWidth: current ? 2 : 1,
                  borderColor: done || current ? c.accent : c.line,
                  borderStyle: done || current ? "solid" : "dashed",
                }}
              >
                {done ? (
                  <Check size={15} color={c.accentText} />
                ) : (
                  <Body size={12} color={current ? c.accent : c.muted}>
                    {String(i + 1)}
                  </Body>
                )}
              </View>
              <Mono size={8.5} color={current ? c.text : c.muted} style={{ textAlign: "center" }}>
                {label}
              </Mono>
            </View>
            {i < STEPS.length - 1 && <View style={{ flex: 1, marginTop: 15, height: 2, backgroundColor: done ? c.accent : c.line, marginHorizontal: -10 }} />}
          </View>
        );
      })}
    </View>
  );
}
