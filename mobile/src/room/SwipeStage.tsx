import { useCallback, useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, { interpolate, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { runOnJS } from "react-native-worklets";
import type { LiveRound } from "@/api";
import { Lock } from "@/components/Icons";
import { PhotoGallery } from "@/components/PhotoGallery";
import { SafetyButton } from "@/components/SafetyButton";
import { Envelope, Postmark, WaxSeal } from "@/components/Stationery";
import { TimerRing } from "@/components/Countdown";
import { Body, Button, Card, Display, ErrorText, Hand, Mono } from "@/components/ui";
import { haptics } from "@/lib/haptics";
import { fade, rise } from "@/lib/motion";
import { send } from "@/live/socket";
import { useColors } from "@/theme/ThemeProvider";
import { StageSteps } from "./StageSteps";

/** Their letter: arrives in its envelope, then opens. With Reduce Motion it's simply there. */
export function OpenedLetter({ name, text }: { name: string; text: string | null }) {
  const reduced = useReducedMotion();
  const [open, setOpen] = useState(reduced);
  useEffect(() => {
    if (reduced) return;
    const t = setTimeout(() => setOpen(true), 1100);
    return () => clearTimeout(t);
  }, [reduced]);

  if (!open) {
    return (
      <Animated.View exiting={undefined} entering={fade()}>
        <Envelope to={`from ${name}`} label="Letter" testID="their-envelope" />
      </Animated.View>
    );
  }
  return (
    <Animated.View entering={rise()} testID="their-letter">
      <Card style={{ paddingTop: 22 }}>
        <View style={{ position: "absolute", right: -6, top: -18 }}>
          <Postmark top="Opened" middle="Together" bottom="just now" size={64} rotate={10} />
        </View>
        <Display size={20} italic color={undefined} style={{ opacity: 0.6 }}>
          Dear you,
        </Display>
        <Display size={22} style={{ marginTop: 8, lineHeight: 32 }}>
          {text}
        </Display>
        <Hand size={30} style={{ textAlign: "right", marginTop: 12 }}>
          — {name}
        </Hand>
      </Card>
    </Animated.View>
  );
}

const THRESHOLD = 120;

/** Thirty seconds to answer, privately. Drag the card, or tap. Only you know what you said. */
export function SwipeStage({ round, now }: { round: LiveRound; now: number }) {
  const c = useColors();
  const reduced = useReducedMotion();
  const [error, setError] = useState<string | null>(null);
  const [flying, setFlying] = useState<"LIKE" | "PASS" | null>(null);
  const [showMine, setShowMine] = useState(false);
  const voted = round.myVote !== null;
  const name = round.partner.firstName;
  const x = useSharedValue(0);

  const choose = useCallback(
    async (choice: "LIKE" | "PASS") => {
      if (voted || flying) return;
      setFlying(choice);
      setError(null);
      haptics.vote();
      x.value = reduced ? 0 : withTiming(choice === "LIKE" ? 700 : -700, { duration: 420 });
      const res = await send("round:vote", { choice });
      if (!res.ok) {
        setError(res.error ?? "Couldn't save your choice");
        setFlying(null);
        x.value = withSpring(0);
      }
    },
    [voted, flying, x, reduced],
  );

  const pan = usePanGesture({
    enabled: !voted && !flying,
    activeOffsetX: [-12, 12],
    failOffsetY: [-18, 18],
    onUpdate: (e) => {
      "worklet";
      x.value = e.translationX;
    },
    onDeactivate: (e) => {
      "worklet";
      if (e.translationX > THRESHOLD || e.velocityX > 700) runOnJS(choose)("LIKE");
      else if (e.translationX < -THRESHOLD || e.velocityX < -700) runOnJS(choose)("PASS");
      else x.value = withSpring(0);
    },
  });

  const cardStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }, { rotate: `${interpolate(x.value, [-260, 260], [-14, 14])}deg` }],
  }));
  const likeStyle = useAnimatedStyle(() => ({ opacity: interpolate(x.value, [30, 130], [0, 1], "clamp") }));
  const passStyle = useAnimatedStyle(() => ({ opacity: interpolate(x.value, [-130, -30], [1, 0], "clamp") }));

  return (
    <View style={{ gap: 18 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <StageSteps stage="SWIPE" />
        <TimerRing endsAt={round.endsAt} stageMs={round.stageMs} now={now} size={58} />
      </View>

      <Display size={28}>
        {voted ? (
          "Nicely done."
        ) : (
          <>
            Write back to{" "}
            <Display size={28} italic>
              {name}
            </Display>
            ?
          </>
        )}
      </Display>

      <OpenedLetter name={name} text={round.partnerIntro} />

      {voted || flying ? (
        <Animated.View entering={fade()} style={{ borderWidth: 1, borderStyle: "dashed", borderColor: c.line, borderRadius: 4, padding: 22, alignItems: "center", gap: 10 }}>
          <View style={{ width: 200 }}>
            <Envelope />
          </View>
          <Display size={28} italic>
            Sealed.
          </Display>
          <Body size={14} muted>
            Only you know what you answered.
          </Body>
        </Animated.View>
      ) : (
        <GestureDetector gesture={pan}>
          <Animated.View style={cardStyle} testID="vote-card">
            <Card style={{ padding: 10, paddingBottom: 12 }}>
              <PhotoGallery photos={round.partner.photos} name={name} age={round.partner.age} bio={round.partner.bio} place={round.partner.place} distance={round.partner.distance} />
              <Animated.View pointerEvents="none" style={[{ position: "absolute", left: 26, top: 34, transform: [{ rotate: "-12deg" }] }, likeStyle]}>
                <WaxSeal size={90} />
              </Animated.View>
              <Animated.View
                pointerEvents="none"
                style={[{ position: "absolute", right: 22, top: 40, transform: [{ rotate: "10deg" }], borderWidth: 3, borderColor: c.text, backgroundColor: c.surface, paddingHorizontal: 10, paddingVertical: 5 }, passStyle]}
              >
                <Mono size={13} color={c.text}>
                  Return to sender
                </Mono>
              </Animated.View>
            </Card>
          </Animated.View>
        </GestureDetector>
      )}

      <View style={{ alignItems: "center" }}>
        <SafetyButton userId={round.partner.id} name={name} roundId={round.id} />
      </View>

      {voted ? (
        <Animated.View entering={fade()} accessibilityRole="summary" style={{ flexDirection: "row", gap: 8, justifyContent: "center", alignItems: "center", borderTopWidth: 1, borderBottomWidth: 1, borderColor: c.line, paddingVertical: 14 }}>
          <Lock size={15} color={c.accent} />
          <Body size={14}>Your answer is sealed. Waiting for {name}…</Body>
        </Animated.View>
      ) : (
        <View style={{ gap: 14 }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 28 }}>
            <Button title="← Not for me" accessibilityLabel="Pass" variant="ghost" size="sm" disabled={!!flying} onPress={() => choose("PASS")} />
            <Pressable accessibilityRole="button" accessibilityLabel="Like" disabled={!!flying} onPress={() => choose("LIKE")} style={({ pressed }) => ({ alignItems: "center", gap: 4, transform: [{ scale: pressed ? 0.9 : 1 }] })}>
              <WaxSeal size={74} />
              <Mono size={10} color={c.like}>
                Yes →
              </Mono>
            </Pressable>
          </View>
          <Body size={12} muted style={{ textAlign: "center" }}>
            Drag the photo or tap. {name} only finds out if you both say yes.
          </Body>
        </View>
      )}

      <View style={{ borderTopWidth: 1, borderColor: c.line, paddingTop: 12 }}>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: showMine }} onPress={() => setShowMine((v) => !v)} style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <Mono size={11}>Your letter</Mono>
          <Mono size={11}>{showMine ? "⌃" : "⌄"}</Mono>
        </Pressable>
        {showMine && (
          <Display size={18} italic color={c.muted} style={{ marginTop: 8, lineHeight: 26 }}>
            {round.myIntro}
          </Display>
        )}
      </View>

      {error && <ErrorText style={{ textAlign: "center" }}>{error}</ErrorText>}
    </View>
  );
}
