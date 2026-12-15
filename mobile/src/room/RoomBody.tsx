import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import Animated from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import type { Me, NextSession, RoomState, RoundResult } from "@/api";
import { RoomScene } from "@/art/RoomScene";
import { Countdown } from "@/components/Countdown";
import { Lock, Mail } from "@/components/Icons";
import { WaxSeal } from "@/components/Stationery";
import { Body, Button, Display, ErrorText, Eyebrow, Field, Mono, Panel } from "@/components/ui";
import { sessionFor } from "@/lib/ages";
import { cleanUsernameInput } from "@/lib/identity";
import { rise } from "@/lib/motion";
import { send } from "@/live/socket";
import { useColors } from "@/theme/ThemeProvider";
import { IntroStage } from "./IntroStage";
import { MatchMoment } from "./MatchMoment";
import { ResultToast } from "./ResultToast";
import { SessionBar } from "./SessionBar";
import { SwipeStage } from "./SwipeStage";

export type RoomNav = { toYou: () => void; toLetters: () => void; toChat: (matchId: string) => void };

type Props = {
  me: Me;
  /** The live snapshot, or null until the socket's first `state`. */
  state: RoomState | null;
  /** /sessions/next, so the schedule shows before the live connection answers. */
  next: NextSession | null;
  now: number;
  connected: boolean;
  connError: string | null;
  result: RoundResult | null;
  clearResult: () => void;
  nav: RoomNav;
};

/**
 * Tonight. Rendered only from the server's `state` snapshot (website: pages/Room.tsx), so reopening the
 * app or reconnecting puts the member back on the same screen and timer.
 */
export function RoomBody({ me, state, next, now, connected, connError, result, clearResult, nav }: Props) {
  const c = useColors();
  const [joinError, setJoinError] = useState<string | null>(null);
  // "Someone in mind": the @username typed in, and whether we're waiting for a chair at their table.
  const [near, setNear] = useState("");
  const [nearOpen, setNearOpen] = useState(false);
  const [seeking, setSeeking] = useState<string | null>(null);
  const phase = state?.phase;

  useEffect(() => {
    if (phase && phase !== "OUTSIDE") setSeeking(null);
  }, [phase]);

  // While waiting for a chair at their table, ask again every few seconds. Stops once seated.
  useEffect(() => {
    if (!seeking || phase !== "OUTSIDE") return;
    let live = true;
    const t = setInterval(async () => {
      const res = await send("room:join", { near: seeking });
      if (!live) return;
      if (!res.ok) {
        setJoinError(res.error ?? "Couldn't join");
        setSeeking(null);
      } else if (!res.waiting) setSeeking(null);
    }, 4000);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, [seeking, phase]);

  // Remember the partner's main photo by round, so the match screen can show it after the round ends.
  const partnerPhotos = useRef(new Map<string, string>());
  const firstPhoto = state?.round?.partner.photos[0];
  if (state?.round && firstPhoto) partnerPhotos.current.set(state.round.id, firstPhoto);

  if (me.status !== "APPROVED" || me.photos.length < 3) {
    const approved = me.status === "APPROVED";
    return (
      <Frame>
        <Panel testID="members-only">
          <View style={{ alignItems: "center" }}>
            <Lock size={30} color={c.accent} />
          </View>
          <Display size={36} style={{ textAlign: "center" }}>
            Members only
          </Display>
          <Body muted style={{ textAlign: "center" }}>
            {approved ? "Add 3 photos to join a room." : "Rooms are open to approved members."}
          </Body>
          {approved && <Button title="Add photos" onPress={nav.toYou} />}
        </Panel>
      </Frame>
    );
  }

  /** Take a seat: anywhere, or at the table of the person typed under "someone in mind". */
  async function join(anywhere = false) {
    setJoinError(null);
    const who = anywhere ? "" : near.trim().replace(/^@+/, "");
    if (anywhere) setSeeking(null);
    const res = await send("room:join", who ? { near: who } : {});
    if (!res.ok) setJoinError(res.error ?? "Couldn't join");
    else if (res.waiting) setSeeking(who);
  }

  const scheduled = sessionFor(next, me.age);
  const s = state;
  const inRoom = !!s?.room && (s.phase === "WAITING" || s.phase === "ROUND");

  const noSession = (
    <Panel testID="phase-no-session">
      <Display size={34} style={{ textAlign: "center" }}>
        No session scheduled
      </Display>
      <Body muted style={{ textAlign: "center" }}>
        Check back soon. We'll be here.
      </Body>
    </Panel>
  );
  const upcoming = (startsAt: string, endsAt: string) => (
    <Panel testID="phase-not-started">
      <Eyebrow center>Almost time</Eyebrow>
      <Display size={40} style={{ textAlign: "center" }}>
        Doors open in
      </Display>
      <Countdown startsAt={startsAt} endsAt={endsAt} size="lg" now={now} />
      <Body muted style={{ textAlign: "center" }}>
        Keep this screen open. You'll be able to join the moment it starts.
      </Body>
    </Panel>
  );

  let body: React.ReactNode;
  if (!s && next && !scheduled) {
    body = noSession;
  } else if (!s && scheduled && new Date(scheduled.startsAt).getTime() > now) {
    body = upcoming(scheduled.startsAt, scheduled.endsAt);
  } else if (connError && !s) {
    body = (
      <Panel testID="phase-error">
        <ErrorText style={{ textAlign: "center" }}>{connError}</ErrorText>
      </Panel>
    );
  } else if (!s) {
    body = (
      <Panel testID="phase-connecting">
        <ActivityIndicator color={c.accent} size="large" accessibilityLabel="Connecting" />
        <Body muted style={{ textAlign: "center" }}>
          Finding your table…
        </Body>
      </Panel>
    );
  } else if (s.phase === "NO_SESSION") {
    body = noSession;
  } else if (s.phase === "NOT_STARTED" && s.session) {
    body = upcoming(s.session.startsAt, s.session.endsAt);
  } else if (s.phase === "OUTSIDE" && seeking) {
    body = (
      <Panel testID="phase-seeking">
        <ActivityIndicator color={c.accent} size="large" />
        <View accessibilityRole="summary" style={{ gap: 8 }}>
          <Eyebrow center>Someone in mind</Eyebrow>
          <Display size={34} style={{ textAlign: "center" }}>
            Saving you a{" "}
            <Display size={34} italic>
              chair
            </Display>
          </Display>
          <Body muted style={{ textAlign: "center" }}>
            You'll sit at <Mono upper={false} size={14} color={c.text}>@{seeking}</Mono>'s table as soon as a chair is free there. If they're not here yet, we'll wait for
            them. They won't know you asked.
          </Body>
        </View>
        <Button title="Take any seat instead" onPress={() => join(true)} />
        <Button title="Stop waiting" variant="ghost" onPress={() => setSeeking(null)} />
      </Panel>
    );
  } else if (s.phase === "OUTSIDE") {
    body = (
      <Panel testID="phase-outside">
        <View style={{ marginHorizontal: -14, marginTop: -8 }}>
          <RoomScene filled={6} pairs={2} height={270} />
        </View>
        <View style={{ gap: 8 }}>
          <Eyebrow center>The table is set</Eyebrow>
          <Display size={42} style={{ textAlign: "center" }}>
            Take a{" "}
            <Display size={42} italic>
              seat
            </Display>
          </Display>
          <Body muted style={{ textAlign: "center" }}>
            You'll sit at a table of up to ten people. Your first letter starts as soon as there's someone for you to write to.
          </Body>
        </View>
        <View style={{ borderWidth: 1, borderStyle: "dashed", borderColor: c.line, borderRadius: 4, padding: 14, gap: 10 }}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: nearOpen || near !== "" }} onPress={() => setNearOpen((v) => !v)}>
            <Body weight="semi" size={14}>
              Have someone in mind?{" "}
              <Body size={14} muted>
                Optional
              </Body>
            </Body>
          </Pressable>
          {(nearOpen || near !== "") && (
            <>
              <Body size={14} muted>
                Type their username and we'll seat you at their table when a chair is free. It looks like any other seat; they're never told.
              </Body>
              <Field
                accessibilityLabel="Their username"
                prefix="@"
                value={near}
                onChangeText={(v) => setNear(cleanUsernameInput(v))}
                maxLength={31}
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="their.username"
              />
            </>
          )}
        </View>
        <Button title={near.trim() ? "Sit at their table" : "Take your seat"} size="lg" icon={<Mail size={18} color={c.accentText} />} onPress={() => join()} />
        {joinError && <ErrorText style={{ textAlign: "center" }}>{joinError}</ErrorText>}
      </Panel>
    );
  } else if (s.phase === "WAITING") {
    body = (
      <Panel testID="phase-waiting">
        <View style={{ marginHorizontal: -14, marginTop: -8 }}>
          <RoomScene filled={s.room?.memberCount ?? 1} pairs={Math.floor(((s.room?.memberCount ?? 1) - 1) / 2)} you height={290} />
        </View>
        <View accessibilityRole="summary" style={{ gap: 8 }}>
          <Eyebrow center>Fresh paper</Eyebrow>
          <Display size={34} style={{ textAlign: "center" }}>
            Finding someone to{" "}
            <Display size={34} italic>
              write to
            </Display>
          </Display>
          <Body muted style={{ textAlign: "center" }}>
            You'll be paired as soon as someone who fits is free. Stay on this screen.
          </Body>
        </View>
      </Panel>
    );
  } else if (s.phase === "ROUND" && s.round) {
    body = s.round.stage === "INTRO" ? <IntroStage key={s.round.id} round={s.round} now={now} /> : <SwipeStage key={s.round.id} round={s.round} now={now} />;
  } else {
    body = (
      <Panel testID="phase-ended">
        <View style={{ alignItems: "center" }}>
          <WaxSeal size={64} />
        </View>
        <Display size={36} style={{ textAlign: "center" }}>
          That's the{" "}
          <Display size={36} italic>
            last post
          </Display>
        </Display>
        <Body muted style={{ textAlign: "center" }}>
          Thanks for coming. Your letters stay open after the session.
        </Body>
        <Button title="Read your letters" onPress={nav.toLetters} />
      </Panel>
    );
  }

  return (
    <Frame
      right={
        inRoom ? (
          <Button title="Leave" variant="ghost" size="sm" onPress={() => send("room:leave")} accessibilityLabel="Leave the table" />
        ) : null
      }
      overlay={
        <>
          {result?.outcome === "MATCH" && (
            <MatchMoment
              key={result.roundId}
              result={result}
              myPhoto={me.photos[0]?.url}
              theirPhoto={partnerPhotos.current.get(result.roundId)}
              onWrite={(id) => {
                clearResult();
                nav.toChat(id);
              }}
              onClose={clearResult}
            />
          )}
          {result && result.outcome !== "MATCH" && <ResultToast key={result.roundId} result={result} onClose={clearResult} />}
        </>
      }
    >
      {s && <SessionBar state={s} now={now} />}
      {!connected && s && (
        <View accessibilityRole="summary" style={{ alignSelf: "center", backgroundColor: c.tint, borderRadius: 3, paddingHorizontal: 14, paddingVertical: 6 }}>
          <Body size={12} weight="semi">
            Reconnecting… your place in the room is kept.
          </Body>
        </View>
      )}
      <Animated.View key={`${s?.phase}-${s?.round?.id ?? ""}-${s?.round?.stage ?? ""}`} entering={rise()}>
        {body}
      </Animated.View>
    </Frame>
  );
}

/** The Tonight screen's paper, header and scroll. */
function Frame({ children, right, overlay }: { children: React.ReactNode; right?: React.ReactNode; overlay?: React.ReactNode }) {
  const c = useColors();
  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20, paddingTop: 6, paddingBottom: 10, borderBottomWidth: 1, borderColor: c.line }}>
        <Display size={26} italic accessibilityRole="header">
          Tonight
        </Display>
        {right}
      </View>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 18, paddingBottom: 60, gap: 16 }}>
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
      {overlay}
    </SafeAreaView>
  );
}
