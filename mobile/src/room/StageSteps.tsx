import { View } from "react-native";
import { Mono } from "@/components/ui";
import { useColors } from "@/theme/ThemeProvider";

/** Where you are in the round: Write — Open — Decide. */
export function StageSteps({ stage }: { stage: "INTRO" | "SWIPE" }) {
  const c = useColors();
  const steps = ["Write", "Open", "Decide"];
  const at = stage === "INTRO" ? 0 : 2;
  return (
    <View accessible accessibilityLabel={`Stage: ${steps[at]}`} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      {steps.map((s, i) => (
        <View key={s} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <View style={{ borderBottomWidth: 2, borderColor: i === at ? c.accent : "transparent", paddingBottom: 2 }}>
            <Mono size={10} color={i === at ? c.text : c.muted} style={{ opacity: i > at ? 0.6 : 1, textDecorationLine: i < at ? "line-through" : "none" }}>
              {s}
            </Mono>
          </View>
          {i < steps.length - 1 && <Mono color={c.line}>—</Mono>}
        </View>
      ))}
    </View>
  );
}
