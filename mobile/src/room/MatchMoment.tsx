import { useEffect } from "react";
import { Modal, View } from "react-native";
import Animated, { ReduceMotion, ZoomIn } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import type { RoundResult } from "@/api";
import { HeartBurst, HeartRain } from "@/art/Hearts";
import { Chat } from "@/components/Icons";
import { Photo } from "@/components/Photo";
import { Stamp, WaxSeal } from "@/components/Stationery";
import { Body, Button, Display, Eyebrow } from "@/components/ui";
import { haptics } from "@/lib/haptics";
import { fade, rise } from "@/lib/motion";
import { useColors } from "@/theme/ThemeProvider";

const arrive = (i: number) => ZoomIn.springify().damping(13).delay(200 + i * 90).reduceMotion(ReduceMotion.System);

/** When both say yes: the two photos arrive as stamps and a wax seal presses down between them. */
export function MatchMoment({
  result,
  myPhoto,
  theirPhoto,
  onWrite,
  onClose,
}: {
  result: RoundResult;
  myPhoto?: string | null;
  theirPhoto?: string | null;
  onWrite: (matchId: string) => void;
  onClose: () => void;
}) {
  const c = useColors();
  useEffect(() => {
    haptics.match();
  }, []);

  return (
    <Modal visible animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg, justifyContent: "center", padding: 24 }}>
        <HeartRain />
        <HeartBurst />
        <View accessibilityViewIsModal style={{ alignItems: "center", gap: 6 }}>
          <Animated.View entering={fade(100)}>
            <Eyebrow center>Signed, sealed</Eyebrow>
          </Animated.View>
          <View style={{ height: 230, width: 290, marginTop: 18, marginBottom: 14 }}>
            {[myPhoto, theirPhoto].map((url, i) => (
              <Animated.View key={i} entering={arrive(i)} style={{ position: "absolute", top: 0, [i === 0 ? "left" : "right"]: 10, transform: [{ rotate: i === 0 ? "-8deg" : "7deg" }] }}>
                <Stamp style={{ width: 138 }}>
                  <Photo url={url} style={{ width: "100%", aspectRatio: 4 / 5 }} />
                </Stamp>
              </Animated.View>
            ))}
            <View style={{ position: "absolute", bottom: -8, left: 145 - 42 }}>
              <WaxSeal size={84} press testID="match-seal" />
            </View>
          </View>
          <Animated.View entering={rise(900)}>
            <Display size={56} italic accessibilityRole="header" style={{ textAlign: "center", lineHeight: 62 }}>
              It's{" "}
              <Display size={56} italic color={c.like}>
                mutual.
              </Display>
            </Display>
          </Animated.View>
          <Animated.View entering={fade(1200)}>
            <Body size={17} muted style={{ textAlign: "center" }}>
              You and {result.partnerName} both said yes.
            </Body>
          </Animated.View>
          <Animated.View entering={rise(1350)} style={{ alignSelf: "stretch", gap: 10, marginTop: 24 }}>
            {result.matchId && (
              <Button title={`Write to ${result.partnerName}`} size="lg" icon={<Chat size={18} color={c.accentText} />} onPress={() => onWrite(result.matchId!)} />
            )}
            <Button title="Back to the table" variant="ghost" size="lg" onPress={onClose} />
            <Body size={12} muted style={{ textAlign: "center", marginTop: 6 }}>
              You keep your seat while you write.
            </Body>
          </Animated.View>
        </View>
      </SafeAreaView>
    </Modal>
  );
}
