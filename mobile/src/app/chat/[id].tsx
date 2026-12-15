import { useEffect, useRef, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, TextInput, View, type TextInputInstance } from "react-native";
import Animated from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useLocalSearchParams } from "expo-router";
import { api, type Conversation, type Message, type Partner } from "@/api";
import { useAuth } from "@/auth/AuthProvider";
import { ArrowLeft, Send } from "@/components/Icons";
import { Avatar, Photo } from "@/components/Photo";
import { SafetyButton } from "@/components/SafetyButton";
import { Stamp, WaxSeal } from "@/components/Stationery";
import { Body, Chip, Display, ErrorText, Hand, Mono } from "@/components/ui";
import { clockTime, dayLabel } from "@/lib/format";
import { fade, rise } from "@/lib/motion";
import { getSocket, send } from "@/live/socket";
import { useColors } from "@/theme/ThemeProvider";
import { fonts } from "@/theme/tokens";

export const icebreakers = ["What made you laugh today?", "Best thing you've eaten this week?", "Your letter made me smile.", "Coffee, tea or chaos?"];

const backToLetters = () => (router.canGoBack() ? router.back() : router.replace("/letters"));

/** Letters with one match: older messages over HTTP, new ones live over Socket.IO (website: Chat). */
export default function Chat() {
  const c = useColors();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { me } = useAuth();
  const [partner, setPartner] = useState<Partner | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const list = useRef<FlatList<Message>>(null);
  const input = useRef<TextInputInstance>(null);

  useEffect(() => {
    if (!id) return;
    let live = true;
    api<Conversation>(`/matches/${id}/messages`)
      .then((d) => {
        if (!live) return;
        setPartner(d.partner);
        // Keep anything that arrived live while the history was loading.
        setMessages((prev) => [...d.messages, ...prev.filter((m) => !d.messages.some((x) => x.id === m.id))]);
      })
      .catch((e) => live && setError((e as Error).message));

    const s = getSocket();
    const onMessage = (m: Message) => {
      if (m.matchId === id) setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
    };
    // If either person blocks, the chat closes.
    const onChanged = () => {
      api(`/matches/${id}/messages`).catch(() => router.replace("/letters"));
    };
    s.on("chat:message", onMessage);
    s.on("matches:changed", onChanged);
    return () => {
      live = false;
      s.off("chat:message", onMessage);
      s.off("matches:changed", onChanged);
    };
  }, [id]);

  async function submit() {
    const body = text.trim();
    if (!body || !id) return;
    setText("");
    setError(null);
    setSending(true);
    const res = await send("chat:send", { matchId: id, body });
    setSending(false);
    if (!res.ok) {
      setError(res.error ?? "Couldn't send");
      setText(body);
    }
  }

  const name = partner?.firstName ?? "…";

  const empty =
    partner && !error ? (
      <Animated.View entering={fade()} style={{ alignItems: "center", gap: 16, paddingVertical: 28 }} testID="chat-empty">
        <View style={{ width: 240, height: 170 }}>
          {[me?.photos[0]?.url, partner.photos[0]].map((url, i) => (
            <View key={i} style={{ position: "absolute", top: 0, [i === 0 ? "left" : "right"]: 6, transform: [{ rotate: i === 0 ? "-8deg" : "8deg" }] }}>
              <Stamp style={{ width: 118 }}>
                <Photo url={url} style={{ width: "100%", aspectRatio: 4 / 5 }} />
              </Stamp>
            </View>
          ))}
          <View style={{ position: "absolute", bottom: -12, left: 120 - 28 }}>
            <WaxSeal size={56} press />
          </View>
        </View>
        <Display size={30} style={{ marginTop: 6 }}>
          Dear{" "}
          <Display size={30} italic>
            {name}
          </Display>
          ,
        </Display>
        <Body size={14} muted style={{ textAlign: "center", maxWidth: 280 }}>
          You both said yes. Write the first line. Share your number or socials only when you want to.
        </Body>
        <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 8 }}>
          {icebreakers.map((t) => (
            <Chip
              key={t}
              onPress={() => {
                setText(t);
                input.current?.focus();
              }}
            >
              {t}
            </Chip>
          ))}
        </View>
      </Animated.View>
    ) : null;

  return (
    <SafeAreaView edges={["top", "bottom"]} style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 10, paddingVertical: 8, borderBottomWidth: 1, borderColor: c.line, backgroundColor: c.surface }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back to letters" onPress={backToLetters} hitSlop={10} style={{ padding: 6 }}>
          <ArrowLeft size={22} color={c.text} />
        </Pressable>
        {partner && <Avatar name={name} url={partner.photos[0]} size={44} />}
        <View style={{ flex: 1 }}>
          <Hand size={28} numberOfLines={1}>
            {name}
            {partner?.age != null ? <Hand size={24} color={c.muted}>{`, ${partner.age}`}</Hand> : null}
          </Hand>
          {partner?.username ? (
            <Mono size={11} upper={false}>
              @{partner.username}
            </Mono>
          ) : null}
          <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: c.like }} />
            <Mono size={9}>Sealed in a round</Mono>
          </View>
        </View>
        {partner && <SafetyButton userId={partner.id} name={name} matchId={id} onDone={() => router.replace("/letters")} />}
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <FlatList
          ref={list}
          data={messages}
          keyExtractor={(m) => m.id}
          contentContainerStyle={{ padding: 16, paddingBottom: 12 }}
          ListEmptyComponent={empty ?? undefined}
          onContentSizeChange={() => list.current?.scrollToEnd({ animated: messages.length > 0 })}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item: m, index: i }) => {
            const mine = m.senderId === me?.id;
            const at = new Date(m.createdAt);
            const prev = messages[i - 1];
            const nextMsg = messages[i + 1];
            const newDay = !prev || new Date(prev.createdAt).toDateString() !== at.toDateString();
            const lastInGroup = !nextMsg || nextMsg.senderId !== m.senderId || new Date(nextMsg.createdAt).getTime() - at.getTime() > 5 * 60_000;
            return (
              <View>
                {newDay && (
                  <Mono size={10} color={c.accent} style={{ textAlign: "center", marginVertical: 14 }}>
                    {dayLabel(at)}
                  </Mono>
                )}
                <Animated.View entering={rise()} style={{ alignItems: mine ? "flex-end" : "flex-start", marginBottom: lastInGroup ? 12 : 4 }}>
                  <View
                    style={{
                      maxWidth: "80%",
                      paddingHorizontal: 14,
                      paddingVertical: 10,
                      borderRadius: 4,
                      backgroundColor: mine ? c.accent : c.surface,
                      borderWidth: mine ? 0 : 1,
                      borderColor: c.line,
                    }}
                  >
                    <Body
                      testID="message"
                      color={mine ? c.accentText : c.text}
                      style={mine ? undefined : { fontFamily: fonts.display, fontSize: 17, lineHeight: 25 }}
                    >
                      {m.body}
                    </Body>
                  </View>
                  {lastInGroup && (
                    <Mono size={10} upper={false} style={{ marginTop: 4, paddingHorizontal: 2 }}>
                      {clockTime(at)}
                    </Mono>
                  )}
                </Animated.View>
              </View>
            );
          }}
        />

        <View style={{ borderTopWidth: 1, borderColor: c.line, backgroundColor: c.surface }}>
          {error && <ErrorText style={{ paddingHorizontal: 16, paddingTop: 8 }}>{error}</ErrorText>}
          <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8, padding: 10 }}>
            <TextInput
              ref={input}
              accessibilityLabel="Message"
              value={text}
              onChangeText={setText}
              maxLength={2000}
              multiline
              placeholder={`Write to ${name}…`}
              placeholderTextColor={c.muted}
              style={{ flex: 1, maxHeight: 120, fontFamily: fonts.display, fontSize: 18, color: c.text, paddingHorizontal: 6, paddingVertical: 10 }}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Send"
              accessibilityState={{ disabled: !text.trim() || sending }}
              disabled={!text.trim() || sending}
              onPress={submit}
              style={({ pressed }) => ({
                width: 46,
                height: 46,
                borderRadius: c.radius,
                backgroundColor: c.accent,
                alignItems: "center",
                justifyContent: "center",
                opacity: !text.trim() ? 0.4 : pressed ? 0.8 : 1,
              })}
            >
              <Send size={20} color={c.accentText} />
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
