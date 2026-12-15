import { useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, View } from "react-native";
import { api, type ReportReason } from "@/api";
import { useColors } from "@/theme/ThemeProvider";
import { withAlpha } from "@/theme/tokens";
import { Close, Shield } from "./Icons";
import { Body, Button, Card, Display, ErrorText, Field, Label, Mono } from "./ui";

/** The server's six reasons (routes/member.ts → reportSchema), with the website's wording. */
export const REPORT_REASONS: [ReportReason, string][] = [
  ["HARASSMENT", "Rude, threatening or harassing"],
  ["INAPPROPRIATE", "Sexual or inappropriate content"],
  ["FAKE_PROFILE", "Fake profile or not their photos"],
  ["UNDERAGE", "Might be under 18"],
  ["SPAM", "Spam, scam or selling something"],
  ["OTHER", "Something else"],
];

type Props = {
  userId: string;
  name: string;
  roundId?: string;
  matchId?: string;
  /** Called after a block or report goes through and the dialog closes. */
  onDone?: (what: "blocked" | "reported") => void;
};

/** "Report or block" and its sheet. Reporting also blocks (website: SafetyDialog). */
export function SafetyButton({ userId, name, roundId, matchId, onDone }: Props) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"menu" | "report" | "block">("menu");
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<"blocked" | "reported" | null>(null);

  function close() {
    if (busy) return;
    setOpen(false);
    setMode("menu");
    setReason(null);
    setDetails("");
    setError(null);
    if (done) onDone?.(done);
    setDone(null);
  }

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      if (mode === "block") await api("/blocks", { method: "POST", body: { userId } });
      else await api("/reports", { method: "POST", body: { userId, reason, details: details.trim() || undefined, roundId, matchId } });
      setDone(mode === "block" ? "blocked" : "reported");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const title = done ? (done === "blocked" ? `${name} is blocked` : "Thanks for telling us") : mode === "report" ? `Report ${name}` : mode === "block" ? `Block ${name}?` : name;

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Report or block"
        onPress={() => setOpen(true)}
        hitSlop={8}
        style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10, paddingVertical: 6, opacity: pressed ? 0.6 : 1 })}
      >
        <Shield size={14} color={c.muted} />
        <Mono size={10.5}>Report or block</Mono>
      </Pressable>

      <Modal visible={open} transparent animationType="slide" onRequestClose={close} statusBarTranslucent>
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, justifyContent: "flex-end", backgroundColor: withAlpha(c.text, 0.4) }}>
          <Pressable accessibilityLabel="Close" style={{ flex: 1 }} onPress={close} />
          <Card style={{ margin: 12, marginBottom: 28, maxHeight: "88%", padding: 0 }}>
            <ScrollView contentContainerStyle={{ padding: 22, gap: 16 }} keyboardShouldPersistTaps="handled">
              <View accessibilityRole="header" style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
                <Display size={24} style={{ flex: 1 }}>
                  {title}
                </Display>
                <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={close} hitSlop={10} disabled={busy}>
                  <Close size={18} color={c.text} />
                </Pressable>
              </View>

              {done ? (
                <>
                  <Body muted>
                    {done === "reported"
                      ? `We'll review it. ${name} is also blocked, so you won't be paired or talk again. They won't be told who reported them.`
                      : "You won't be paired or talk again, and your chat is closed. They aren't told. You can undo this on your profile."}
                  </Body>
                  <Button title="Done" onPress={close} />
                </>
              ) : mode === "menu" ? (
                <>
                  <MenuItem title="Report" body="Tell us something's wrong. We'll review it, and they'll be blocked for you." onPress={() => setMode("report")} />
                  <MenuItem title="Block" body="Never be paired or chat again. They aren't told." onPress={() => setMode("block")} />
                </>
              ) : mode === "block" ? (
                <>
                  <Body muted>You won't be paired with {name} again, your round with them ends, and any chat closes for both of you.</Body>
                  {error && <ErrorText>{error}</ErrorText>}
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    <Button title="Back" variant="ghost" onPress={() => setMode("menu")} style={{ flex: 1 }} />
                    <Button title="Block" busy={busy} busyTitle="Blocking…" onPress={submit} style={{ flex: 1 }} />
                  </View>
                </>
              ) : (
                <>
                  <View accessibilityRole="radiogroup" accessibilityLabel="What happened?" style={{ gap: 8 }}>
                    <Label>What happened?</Label>
                    {REPORT_REASONS.map(([v, label]) => {
                      const on = reason === v;
                      return (
                        <Pressable
                          key={v}
                          accessibilityRole="radio"
                          accessibilityState={{ checked: on }}
                          accessibilityLabel={label}
                          onPress={() => setReason(v)}
                          style={{ flexDirection: "row", alignItems: "center", gap: 12, borderWidth: 1.5, borderRadius: c.radius, borderColor: on ? c.accent : c.line, backgroundColor: on ? c.tint : "transparent", padding: 13 }}
                        >
                          <View style={{ width: 16, height: 16, borderRadius: 8, borderWidth: 1.5, borderColor: on ? c.accent : c.muted, alignItems: "center", justifyContent: "center" }}>
                            {on && <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.accent }} />}
                          </View>
                          <Body size={14}>{label}</Body>
                        </Pressable>
                      );
                    })}
                  </View>
                  <View>
                    <Label right={<Body size={13} muted>optional</Body>}>More details</Label>
                    <Field
                      accessibilityLabel="More details"
                      value={details}
                      onChangeText={setDetails}
                      maxLength={1000}
                      multiline
                      numberOfLines={3}
                      style={{ minHeight: 84 }}
                      placeholder="Anything that helps us understand"
                    />
                  </View>
                  {error && <ErrorText>{error}</ErrorText>}
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    <Button title="Back" variant="ghost" onPress={() => setMode("menu")} style={{ flex: 1 }} />
                    <Button title="Send report" busy={busy} busyTitle="Sending…" disabled={!reason} onPress={submit} style={{ flex: 1 }} />
                  </View>
                </>
              )}
            </ScrollView>
          </Card>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}

function MenuItem({ title, body, onPress }: { title: string; body: string; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      style={({ pressed }) => ({ borderWidth: 1.5, borderColor: pressed ? c.accent : c.line, borderRadius: c.radius, padding: 14, gap: 2 })}
    >
      <Body weight="bold">{title}</Body>
      <Body size={14} muted>
        {body}
      </Body>
    </Pressable>
  );
}
