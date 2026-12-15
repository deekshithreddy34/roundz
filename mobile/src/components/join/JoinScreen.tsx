import { useState, type ReactNode } from "react";
import { KeyboardAvoidingView, Platform, View } from "react-native";
import Animated from "react-native-reanimated";
import { router } from "expo-router";
import { api, emailSignInEnabled } from "@/api";
import { RoomScene, SceneNote } from "@/art/RoomScene";
import { useAuth } from "@/auth/AuthProvider";
import { sessionFor } from "@/lib/ages";
import { formatSession } from "@/lib/format";
import { slideIn } from "@/lib/motion";
import { useColors, useSessionTheme } from "@/theme/ThemeProvider";
import { ArrowRight, Camera, Chat, Pen, User } from "../Icons";
import { Photo } from "../Photo";
import { PhotoManager } from "../PhotoManager";
import { Stamp, WaxSeal } from "../Stationery";
import { Body, Button, Card, Display, ErrorText, Hand, Mono, Screen, Spinner } from "../ui";
import { ProfileForm } from "./ProfileForm";
import { SignInButtons } from "./SignInButtons";
import { Stepper } from "./Stepper";

function Title({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <Display size={32} accessibilityRole="header">
        {children}
      </Display>
      {sub ? <Body muted>{sub}</Body> : null}
    </View>
  );
}

/**
 * Everything about getting in (website: JoinCard): sign in → about you → 3 photos → review.
 * Also shows "Better photos" (with the team's note and "Send for review again") and "Not this time".
 */
export function JoinScreen() {
  const c = useColors();
  const { me, loading, logout, refresh } = useAuth();
  const { next, theme } = useSessionTheme();
  const [error, setError] = useState<string | null>(null);
  const mine = sessionFor(next, me?.age);
  const when = mine ? formatSession(mine.startsAt) : null;

  async function resubmit() {
    setError(null);
    try {
      await api("/me/resubmit", { method: "POST", body: {} });
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  let step: string;
  let body: ReactNode;
  if (loading) {
    step = "loading";
    body = <Spinner label="Loading" />;
  } else if (!me) {
    step = "signin";
    body = (
      <View style={{ gap: 22 }}>
        <Stepper at={0} />
        <Title sub="It takes about two minutes. A real person reviews every request.">
          Request an{" "}
          <Display size={32} italic>
            invitation
          </Display>
        </Title>
        <View style={{ flexDirection: "row", gap: 8 }}>
          {[
            { Icon: User, label: emailSignInEnabled() ? "Google or email" : "Sign in with Google" },
            { Icon: Pen, label: "First name" },
            { Icon: Camera, label: "3 good photos" },
          ].map(({ Icon, label }) => (
            <View key={label} style={{ flex: 1, alignItems: "center", gap: 8, borderWidth: 1, borderStyle: "dashed", borderColor: c.line, borderRadius: 3, paddingVertical: 12, paddingHorizontal: 4 }}>
              <Icon size={20} color={c.accent} />
              <Mono size={9} color={c.text} style={{ textAlign: "center" }}>
                {label}
              </Mono>
            </View>
          ))}
        </View>
        <SignInButtons />
      </View>
    );
  } else if (!me.profileComplete) {
    step = "profile";
    body = (
      <View style={{ gap: 22 }}>
        <Stepper at={1} />
        <Title sub="Your table sees your first name and age. Matches also see your @username.">A little about you</Title>
        <ProfileForm />
      </View>
    );
  } else if ((me.status === "PENDING" && me.photos.length < 3) || me.status === "CHANGES_REQUESTED") {
    const changes = me.status === "CHANGES_REQUESTED";
    step = "photos";
    body = (
      <View style={{ gap: 22 }}>
        <Stepper at={2} />
        <Title sub={changes ? undefined : "Clear, recent photos of just you. These are the first thing your partner sees."}>
          {changes ? "Let's update your photos" : "Add your best three"}
        </Title>
        {changes && (
          <View style={{ flexDirection: "row", gap: 12, backgroundColor: c.tint, borderRadius: c.radius, padding: 14 }}>
            <Chat size={20} color={c.text} />
            <View style={{ flex: 1 }}>
              <Body weight="bold" size={14}>
                A note from the team
              </Body>
              <Body size={14}>{me.reviewNote}</Body>
            </View>
          </View>
        )}
        <PhotoManager photos={me.photos} onChange={() => refresh()} />
        {changes && (
          <Button title="Send for review again" disabled={me.photos.length < 3} onPress={resubmit} iconRight={<ArrowRight size={16} color={c.accentText} />} />
        )}
        {error && <ErrorText>{error}</ErrorText>}
      </View>
    );
  } else if (me.status === "PENDING") {
    step = "review";
    body = (
      <View style={{ gap: 22 }}>
        <Stepper at={3} />
        <View style={{ height: 170, alignItems: "center", justifyContent: "center" }} accessible={false}>
          <View style={{ flexDirection: "row" }}>
            {me.photos.slice(0, 3).map((p, i) => (
              <Stamp key={p.id} rotate={(i - 1) * 8} style={{ width: 96, marginHorizontal: -10, marginTop: i === 1 ? -8 : 8, zIndex: i === 1 ? 2 : 1 }}>
                <Photo url={p.url} style={{ width: "100%", aspectRatio: 4 / 5 }} />
              </Stamp>
            ))}
          </View>
          <View style={{ position: "absolute", bottom: 0, flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, borderRadius: 3, paddingHorizontal: 10, paddingVertical: 4 }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.accent }} />
            <Mono size={10} color={c.text}>
              In review
            </Mono>
          </View>
        </View>
        <Title
          sub={
            <>
              We're looking at your profile now. Once you're approved you can join{" "}
              {when ? (
                <Body weight="bold" color={c.text}>
                  {when}
                </Body>
              ) : (
                "the next session"
              )}
              .
            </>
          }
        >
          You're on the list, {me.firstName}.
        </Title>
      </View>
    );
  } else {
    // REJECTED. (APPROVED members never see this screen; they're sent to Tonight.)
    step = me.status;
    body = (
      <View style={{ gap: 14, alignItems: "center", paddingVertical: 12 }}>
        <View style={{ opacity: 0.5 }}>
          <WaxSeal size={52} />
        </View>
        <Display size={32} accessibilityRole="header" style={{ textAlign: "center" }}>
          Not this time
        </Display>
        <Body muted style={{ textAlign: "center" }}>
          We couldn't approve your request this time. Thank you for your interest.
        </Body>
      </View>
    );
  }

  return (
    <Screen scroll={false}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <Animated.ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 18, paddingBottom: 48, gap: 18 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingTop: 4 }}>
            <WaxSeal size={34} />
            <Display size={28} italic>
              Roundz
            </Display>
          </View>
          {!me && (
            <View style={{ gap: 4 }}>
              <Display size={40} style={{ lineHeight: 44 }}>
                Write a letter.{" "}
                <Display size={40} italic color={c.accent}>
                  Then decide.
                </Display>
              </Display>
              {theme.copy?.tagline && theme.copy.tagline !== "Write a letter. Then decide." ? <Body muted>{theme.copy.tagline}</Body> : null}
              <Body size={17} muted style={{ marginTop: 10, lineHeight: 26 }}>
                Ten people, one table. You get sixty seconds to write to someone. Your letters travel sealed and open at the same moment. Only then do you decide,
                privately.
              </Body>
            </View>
          )}
          {!me && (
            <View style={{ marginHorizontal: -18 }}>
              <RoomScene filled={9} pairs={3} height={340}>
                <SceneNote style={{ left: 14, top: "6%" }} rotate={-4}>
                  <Hand size={20}>sealed until you both write</Hand>
                </SceneNote>
                <SceneNote style={{ right: 10, top: "47%" }} rotate={3}>
                  <Hand size={20}>3 letters in flight</Hand>
                  <WaxSeal size={20} />
                </SceneNote>
                <SceneNote style={{ left: "16%", bottom: "2%" }} rotate={-2}>
                  <Hand size={20}>nobody sees a pass</Hand>
                </SceneNote>
              </RoomScene>
            </View>
          )}
          <Card style={{ padding: 22 }}>
            <Animated.View key={step} entering={slideIn()}>
              {body}
            </Animated.View>
            {me && (
              <View style={{ marginTop: 26, borderTopWidth: 1, borderColor: c.line, paddingTop: 14, flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
                <Body size={12} muted numberOfLines={1} style={{ flexShrink: 1 }}>
                  Signed in as {me.email} ·
                </Body>
                <Button title="Sign out" variant="link" onPress={logout} />
              </View>
            )}
          </Card>
          <View style={{ flexDirection: "row", justifyContent: "center", gap: 20 }}>
            <Button title="Privacy" variant="link" color={c.muted} onPress={() => router.push("/privacy")} />
            <Button title="Terms" variant="link" color={c.muted} onPress={() => router.push("/terms")} />
          </View>
        </Animated.ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
