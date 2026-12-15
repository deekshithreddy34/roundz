import { useEffect } from "react";
import { View } from "react-native";
import Animated, { FadeOutDown, ReduceMotion, SlideInDown } from "react-native-reanimated";
import type { RoundResult } from "@/api";
import { Mail } from "@/components/Icons";
import { Body, Card } from "@/components/ui";
import { useColors } from "@/theme/ThemeProvider";

export function resultText(r: RoundResult) {
  if (r.outcome === "NO_MATCH") return `Not mutual with ${r.partnerName} this time.`;
  if (r.partnerLeft) return `${r.partnerName} left the room.`;
  return `Time ran out with ${r.partnerName}.`;
}

/** No match, time ran out, or your partner left: fresh paper and someone new. Goes away after 4 s. */
export function ResultToast({ result, onClose }: { result: RoundResult; onClose: () => void }) {
  const c = useColors();
  useEffect(() => {
    const id = setTimeout(onClose, 4_000);
    return () => clearTimeout(id);
  }, [result, onClose]);

  return (
    <Animated.View
      entering={SlideInDown.springify().damping(20).reduceMotion(ReduceMotion.System)}
      exiting={FadeOutDown.reduceMotion(ReduceMotion.System)}
      pointerEvents="box-none"
      style={{ position: "absolute", left: 16, right: 16, bottom: 20 }}
    >
      <Card style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14 }}>
        <Mail size={20} color={c.accent} />
        <View accessibilityRole="alert" style={{ flex: 1 }}>
          <Body size={14}>
            {resultText(result)}{" "}
            <Body size={14} muted>
              Finding someone new…
            </Body>
          </Body>
        </View>
      </Card>
    </Animated.View>
  );
}
