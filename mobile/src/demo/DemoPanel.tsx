/* DEMO MODE ONLY: a small "Demo" button that jumps to any screen. Rendered only when EXPO_PUBLIC_DEMO=true. */
import { useState } from "react";
import { Modal, Pressable, ScrollView, View } from "react-native";
import { router } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { meKey } from "@/auth/AuthProvider";
import { Body, Card, Chip, Display, Mono } from "@/components/ui";
import { nextSessionKey, useColors } from "@/theme/ThemeProvider";
import { withAlpha } from "@/theme/tokens";
import { setJoinScene, setRoomScene, showResult, type JoinScene, type ResultScene, type RoomScene } from "./server";

const joinScenes: [JoinScene, string][] = [
  ["signed-out", "Signed out"],
  ["about-you", "About you"],
  ["photos", "Add photos"],
  ["review", "In review"],
  ["changes", "Better photos"],
  ["rejected", "Not this time"],
  ["member", "Approved member"],
];

const roomScenes: [RoomScene, string][] = [
  ["no-session", "No session"],
  ["not-started", "Countdown"],
  ["outside", "Take a seat"],
  ["waiting", "Fresh paper"],
  ["writing", "Writing a letter"],
  ["sealed", "Letter sealed"],
  ["voting", "Letters opened · vote"],
  ["ended", "Session over"],
];

const results: [ResultScene, string][] = [
  ["match", "It's mutual"],
  ["no-match", "Not mutual"],
  ["partner-left", "Partner left"],
];

export function DemoPanel() {
  const c = useColors();
  const qc = useQueryClient();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);

  async function reload() {
    await Promise.all([qc.refetchQueries({ queryKey: meKey }), qc.refetchQueries({ queryKey: nextSessionKey })]);
  }

  async function join(scene: JoinScene) {
    setOpen(false);
    setJoinScene(scene);
    await reload();
    router.replace(scene === "member" ? "/tonight" : "/join");
  }

  async function room(scene: RoomScene) {
    setOpen(false);
    setJoinScene("member");
    setRoomScene(scene);
    await reload();
    router.replace("/tonight");
  }

  async function result(r: ResultScene) {
    setOpen(false);
    setJoinScene("member");
    await reload();
    router.replace("/tonight");
    setTimeout(() => showResult(r), 400);
  }

  async function go(path: "/letters" | "/you") {
    setOpen(false);
    setJoinScene("member");
    await reload();
    router.replace(path);
  }

  const section = (title: string, items: [string, string][], onPick: (v: string) => void) => (
    <View style={{ gap: 8 }}>
      <Mono>{title}</Mono>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {items.map(([v, label]) => (
          <Chip key={v} onPress={() => onPick(v)}>
            {label}
          </Chip>
        ))}
      </View>
    </View>
  );

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Demo: jump to a screen"
        onPress={() => setOpen(true)}
        style={({ pressed }) => ({
          position: "absolute",
          right: 12,
          top: insets.top + 8,
          backgroundColor: c.like,
          borderRadius: 14,
          paddingHorizontal: 12,
          paddingVertical: 6,
          opacity: pressed ? 0.8 : 0.95,
        })}
      >
        <Mono color="#fff" size={10}>
          Demo
        </Mono>
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable accessibilityLabel="Close" onPress={() => setOpen(false)} style={{ flex: 1, backgroundColor: withAlpha(c.text, 0.4), justifyContent: "center", padding: 16 }}>
          <Pressable onPress={() => {}} style={{ maxHeight: "92%" }}>
            <Card style={{ padding: 0 }}>
              <ScrollView contentContainerStyle={{ padding: 20, gap: 18 }}>
                <View style={{ gap: 4 }}>
                  <Display size={26}>Demo</Display>
                  <Body size={13} muted>
                    Made-up people and a pretend server inside the app. Nothing is sent anywhere. Jump to any screen, or just use the app: take a seat
                    and the rounds play out on their own.
                  </Body>
                </View>
                {section("Joining", joinScenes, (v) => void join(v as JoinScene))}
                {section("Tonight", roomScenes, (v) => void room(v as RoomScene))}
                {section("End of a round", results, (v) => void result(v as ResultScene))}
                {section(
                  "Member screens",
                  [
                    ["/letters", "Letters"],
                    ["/you", "You"],
                  ],
                  (v) => void go(v as "/letters" | "/you"),
                )}
              </ScrollView>
            </Card>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}
