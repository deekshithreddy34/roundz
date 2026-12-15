import { useRef, useState } from "react";
import { TextInput, View, type TextInputInstance } from "react-native";
import Animated from "react-native-reanimated";
import type { LiveRound } from "@/api";
import { Lock } from "@/components/Icons";
import { PhotoGallery } from "@/components/PhotoGallery";
import { SafetyButton } from "@/components/SafetyButton";
import { Envelope, Postmark } from "@/components/Stationery";
import { TimerRing } from "@/components/Countdown";
import { Body, Button, Card, Chip, Display, ErrorText, Hand, Mono, RuledLines } from "@/components/ui";
import { haptics } from "@/lib/haptics";
import { rise, slideIn } from "@/lib/motion";
import { send } from "@/live/socket";
import { useColors } from "@/theme/ThemeProvider";
import { fonts } from "@/theme/tokens";
import { StageSteps } from "./StageSteps";

export const INTRO_MAX = 500;

export const starters = (name: string) => [`Hi ${name}! `, "My perfect Sunday is ", "Ask me about ", "Two truths and a lie: ", "Right now I'm obsessed with "];

/**
 * Sixty seconds to write. You see who you're writing to (name, age, bio, place, distance band and their
 * three photos) while you write. Your letter is sealed until you've both written.
 */
export function IntroStage({ round, now }: { round: LiveRound; now: number }) {
  const c = useColors();
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const box = useRef<TextInputInstance>(null);
  const name = round.partner.firstName;

  async function submit() {
    if (!text.trim()) return;
    setSending(true);
    setError(null);
    const res = await send("round:intro", { text });
    setSending(false);
    if (!res.ok) setError(res.error ?? "Couldn't send");
    else haptics.sent();
  }

  function addStarter(s: string) {
    setText((t) => (t.trim() ? `${t.trimEnd()} ${s}` : s).slice(0, INTRO_MAX));
    box.current?.focus();
  }

  return (
    <View style={{ gap: 20 }}>
      {/* their photos, as a print pinned to the desk */}
      <Animated.View entering={slideIn()}>
        <Card style={{ padding: 10, paddingBottom: 12, transform: [{ rotate: "-1deg" }] }}>
          <PhotoGallery photos={round.partner.photos} name={name} age={round.partner.age} bio={round.partner.bio} place={round.partner.place} distance={round.partner.distance}>
            <Body size={13} color="rgba(255,255,255,0.85)">
              Tap the sides for more photos
            </Body>
          </PhotoGallery>
          <Hand size={26} color={c.text} style={{ textAlign: "center", marginTop: 10, opacity: 0.85 }}>
            you're writing to {name}
          </Hand>
          <View style={{ alignItems: "center" }}>
            <SafetyButton userId={round.partner.id} name={name} roundId={round.id} />
          </View>
        </Card>
      </Animated.View>

      {round.myIntro ? (
        <Animated.View key="sealed" entering={rise()} style={{ gap: 18 }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <StageSteps stage="INTRO" />
            <TimerRing endsAt={round.endsAt} stageMs={round.stageMs} now={now} size={60} />
          </View>
          <Envelope to={name} testID="sealed-envelope">
            <Postmark top="Sealed" middle="Room" bottom="tonight" size={58} />
          </Envelope>
          <View accessibilityRole="summary" style={{ alignItems: "center" }}>
            {round.partnerIntroDone ? (
              <Body weight="medium" style={{ textAlign: "center" }}>
                Both letters are sealed. Opening…
              </Body>
            ) : (
              <Body size={14} muted style={{ textAlign: "center" }}>
                {name} is still writing. Both letters open at the same moment.
              </Body>
            )}
          </View>
        </Animated.View>
      ) : (
        <Animated.View key="write" entering={rise(150)}>
          <Card style={{ gap: 16 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
              <View style={{ gap: 10, flex: 1 }}>
                <StageSteps stage="INTRO" />
                <Display size={34} italic>
                  Dear {name},
                </Display>
              </View>
              <TimerRing endsAt={round.endsAt} stageMs={round.stageMs} now={now} />
            </View>
            <View style={{ minHeight: 180 }}>
              <RuledLines top={33} />
              <TextInput
                ref={box}
                accessibilityLabel={`Your letter to ${name}`}
                autoFocus
                multiline
                maxLength={INTRO_MAX}
                value={text}
                onChangeText={setText}
                placeholder="A line or a paragraph. Be yourself."
                placeholderTextColor={c.muted}
                textAlignVertical="top"
                style={{ fontFamily: fonts.display, fontSize: 20, lineHeight: 30, color: c.text, minHeight: 180, paddingTop: 4 }}
              />
              <Mono size={10} upper={false} style={{ position: "absolute", right: 2, bottom: -14 }} testID="letter-count">
                {text.length}/{INTRO_MAX}
              </Mono>
            </View>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, paddingTop: 8 }}>
              {starters(name).map((s) => (
                <Chip key={s} onPress={() => addStarter(s)}>
                  {`${s.trim()}…`}
                </Chip>
              ))}
            </View>
            <View style={{ borderTopWidth: 1, borderColor: c.line, paddingTop: 14, gap: 12 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Lock size={13} color={c.muted} />
                <Body size={12} muted>
                  Sealed until you've both written
                </Body>
              </View>
              <Button title="Seal and send" busy={sending} busyTitle="Sealing…" disabled={!text.trim()} onPress={submit} />
            </View>
            {error && <ErrorText>{error}</ErrorText>}
          </Card>
        </Animated.View>
      )}
    </View>
  );
}
