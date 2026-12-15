import { useEffect } from "react";
import { Pressable, ScrollView, View } from "react-native";
import Animated from "react-native-reanimated";
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { api, type MatchRow } from "@/api";
import { HeartSpin } from "@/art/Hearts";
import { ArrowRight } from "@/components/Icons";
import { Avatar, Photo } from "@/components/Photo";
import { Postmark, Stamp, WaxSeal } from "@/components/Stationery";
import { Body, Button, Card, Display, ErrorText, Eyebrow, Hand, Mono, Screen } from "@/components/ui";
import { shortTime } from "@/lib/format";
import { pop, rise } from "@/lib/motion";
import { getSocket } from "@/live/socket";
import { useColors } from "@/theme/ThemeProvider";

export const matchesKey = ["matches"] as const;

const openChat = (id: string) => router.push({ pathname: "/chat/[id]", params: { id } });

/** Your correspondence: everyone you both said yes to (website: Matches). */
export default function Letters() {
  const c = useColors();
  const { data: matches, error, refetch } = useQuery({ queryKey: matchesKey, queryFn: () => api<MatchRow[]>("/matches") });

  // A block (by either person) or a new match changes the list.
  useEffect(() => {
    const s = getSocket();
    const reload = () => void refetch();
    s.on("matches:changed", reload);
    return () => {
      s.off("matches:changed", reload);
    };
  }, [refetch]);

  const fresh = matches?.filter((m) => !m.lastMessage) ?? [];
  const talking = matches?.filter((m) => m.lastMessage) ?? [];

  return (
    <Screen>
      <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between" }}>
        <View style={{ gap: 4 }}>
          <Eyebrow>Correspondence</Eyebrow>
          <Display size={46} italic accessibilityRole="header">
            Letters
          </Display>
        </View>
        {matches && matches.length > 0 && (
          <Animated.View entering={pop(200)}>
            <Postmark top="Mutual" middle={String(matches.length).padStart(2, "0")} bottom={matches.length === 1 ? "seal" : "seals"} size={70} />
          </Animated.View>
        )}
      </View>

      {error && <ErrorText>{(error as Error).message}</ErrorText>}
      {!matches && !error && (
        <View style={{ gap: 10 }} accessibilityLabel="Loading">
          {[0, 1, 2].map((i) => (
            <View key={i} style={{ height: 76, borderRadius: 4, backgroundColor: c.tint }} />
          ))}
        </View>
      )}

      {matches?.length === 0 && (
        <Card style={{ alignItems: "center", gap: 16, paddingVertical: 32 }} testID="letters-empty">
          <HeartSpin size={92} />
          <Display size={30} style={{ textAlign: "center" }}>
            No letters{" "}
            <Display size={30} italic>
              yet
            </Display>
          </Display>
          <Body muted style={{ textAlign: "center" }}>
            When you and the person you wrote to both say yes, your correspondence starts here.
          </Body>
          <Button title="Take a seat tonight" iconRight={<ArrowRight size={16} color={c.accentText} />} onPress={() => router.navigate("/tonight")} />
        </Card>
      )}

      {fresh.length > 0 && (
        <View style={{ gap: 12 }}>
          <Eyebrow>{`Freshly sealed · ${fresh.length}`}</Eyebrow>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 16, paddingVertical: 6 }}>
            {fresh.map((m, i) => (
              <Animated.View key={m.id} entering={rise(80 * i)} style={{ width: 132 }}>
                <Pressable accessibilityRole="button" accessibilityLabel={`Write first to ${m.partner.firstName ?? "Someone"}`} onPress={() => openChat(m.id)}>
                  <View>
                    <Stamp>
                      <Photo url={m.partner.photos[0]} style={{ width: "100%", aspectRatio: 3 / 4 }} />
                    </Stamp>
                    <View style={{ position: "absolute", right: -10, bottom: -10 }}>
                      <WaxSeal size={36} />
                    </View>
                  </View>
                  <Hand size={24} numberOfLines={1} style={{ textAlign: "center", marginTop: 12 }}>
                    {m.partner.firstName}
                    {m.partner.age != null ? <Hand size={24} color={c.muted}>{`, ${m.partner.age}`}</Hand> : null}
                  </Hand>
                  <Mono size={9.5} color={c.accent} style={{ textAlign: "center", marginTop: 2 }}>
                    Write first →
                  </Mono>
                </Pressable>
              </Animated.View>
            ))}
          </ScrollView>
        </View>
      )}

      {talking.length > 0 && (
        <View style={{ gap: 10 }}>
          <Eyebrow>In correspondence</Eyebrow>
          {talking.map((m, i) => {
            const name = m.partner.firstName ?? "Someone";
            const last = m.lastMessage!;
            const theirs = last.senderId === m.partner.id;
            return (
              <Animated.View key={m.id} entering={rise(60 * i)}>
                <Pressable accessibilityRole="button" accessibilityLabel={`Letters with ${name}`} onPress={() => openChat(m.id)}>
                  {({ pressed }) => (
                    <Card style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 13, paddingHorizontal: 14, opacity: pressed ? 0.85 : 1 }}>
                      <Avatar name={name} url={m.partner.photos[0]} size={54} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 8 }}>
                          <Hand size={24} numberOfLines={1} style={{ flexShrink: 1 }}>
                            {name}
                            {m.partner.age != null ? <Hand size={24} color={c.muted}>{`, ${m.partner.age}`}</Hand> : null}
                          </Hand>
                          <Mono size={9.5}>{shortTime(last.createdAt)}</Mono>
                        </View>
                        <Display size={15} italic={!theirs} color={theirs ? c.text : c.muted} numberOfLines={1}>
                          {theirs ? "" : "You: "}
                          {last.body}
                        </Display>
                      </View>
                      {theirs && (
                        <Mono size={9.5} color={c.like} accessibilityLabel="Your turn to reply">
                          Your turn
                        </Mono>
                      )}
                    </Card>
                  )}
                </Pressable>
              </Animated.View>
            );
          })}
        </View>
      )}
    </Screen>
  );
}
