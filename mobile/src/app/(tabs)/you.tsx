import type { ReactNode } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { useAuth } from "@/auth/AuthProvider";
import { PhotoGallery } from "@/components/PhotoGallery";
import { PhotoManager } from "@/components/PhotoManager";
import { BioEditor } from "@/components/profile/BioEditor";
import { BlockedList } from "@/components/profile/BlockedList";
import { DeleteAccount } from "@/components/profile/DeleteAccount";
import { LocationEditor } from "@/components/profile/LocationEditor";
import { PlaceEditor } from "@/components/profile/PlaceEditor";
import { Body, Button, Card, Display, Eyebrow, Mono, Screen } from "@/components/ui";
import { useColors } from "@/theme/ThemeProvider";

const labels: Record<string, string> = {
  WOMAN: "Woman",
  MAN: "Man",
  NON_BINARY: "Non-binary",
  WOMEN: "Women",
  MEN: "Men",
  EVERYONE: "Everyone",
};
const statusText: Record<string, string> = {
  APPROVED: "Approved member",
  PENDING: "In review",
  CHANGES_REQUESTED: "Photos need an update",
  REJECTED: "Not approved",
};

function Section({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return (
    <Card style={{ gap: 14 }}>
      <View style={{ gap: 4 }}>
        <Display size={24} accessibilityRole="header">
          {title}
        </Display>
        {sub ? (
          <Body size={14} muted>
            {sub}
          </Body>
        ) : null}
      </View>
      {children}
    </Card>
  );
}

/** Your profile: preview, photos, bio, place, location, blocked list, account (website: Profile). */
export default function You() {
  const c = useColors();
  const { me, refresh, logout } = useAuth();
  if (!me) return null;
  const name = me.firstName ?? "You";
  const reload = () => void refresh();

  return (
    <Screen>
      <View style={{ gap: 2 }}>
        <Eyebrow>Your profile</Eyebrow>
        <Display size={44} accessibilityRole="header">
          {name}
        </Display>
        {me.username && (
          <Mono size={13} upper={false}>
            @{me.username}
          </Mono>
        )}
      </View>

      <View style={{ gap: 10 }}>
        <Body size={14} weight="bold" muted>
          How your round partner sees you
        </Body>
        <Card style={{ padding: 8 }}>
          {me.photos.length > 0 ? (
            <PhotoGallery photos={me.photos.map((p) => p.url)} name={name} age={me.age} bio={me.bio} place={me.place}>
              <Body size={13} color="rgba(255,255,255,0.85)">
                Tap the sides to flip through
              </Body>
            </PhotoGallery>
          ) : (
            <View style={{ aspectRatio: 4 / 5, backgroundColor: c.tint, borderRadius: c.radius, alignItems: "center", justifyContent: "center", padding: 30 }}>
              <Body weight="semi" muted style={{ textAlign: "center" }}>
                Add a photo to see your preview
              </Body>
            </View>
          )}
        </Card>
      </View>

      <Section title="Photos">
        <PhotoManager photos={me.photos} onChange={reload} />
        {me.status === "APPROVED" && me.photos.length < 3 && (
          <View style={{ backgroundColor: c.tint, borderRadius: c.radius, padding: 14 }}>
            <Body size={14} weight="medium">
              You need 3 photos to join a room.
            </Body>
          </View>
        )}
      </Section>

      <Section title="Bio">
        <BioEditor bio={me.bio} onSaved={reload} />
      </Section>

      <Section title="Where you spend your days" sub="People from the same place are paired with you first.">
        <PlaceEditor place={me.place} onSaved={reload} />
      </Section>

      <Section title="Location" sub={`Used to pair you with people nearby. Nobody sees where you are, only a rough distance like "under 5 km away".`}>
        <LocationEditor savedAt={me.locationAt} onSaved={reload} />
      </Section>

      {me.status === "APPROVED" && (
        <Section title="Blocked" sub="Unblocking lets you be paired again, and reopens a chat you had.">
          <BlockedList />
        </Section>
      )}

      <Card padded={false}>
        {[
          ["Status", statusText[me.status] ?? me.status],
          ["I am a", me.gender ? labels[me.gender] : "—"],
          ["I'd like to meet", me.interestedIn ? labels[me.interestedIn] : "—"],
          ["Signed in as", me.email],
        ].map(([k, v], i) => (
          <View key={k} style={{ flexDirection: "row", justifyContent: "space-between", gap: 12, paddingHorizontal: 18, paddingVertical: 14, borderTopWidth: i ? 1 : 0, borderColor: c.line }}>
            <Body size={14} muted>
              {k}
            </Body>
            <Body size={14} weight="semi" numberOfLines={1} style={{ flexShrink: 1 }}>
              {v}
            </Body>
          </View>
        ))}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 20, alignItems: "center", paddingHorizontal: 18, paddingVertical: 10, borderTopWidth: 1, borderColor: c.line }}>
          <Button title="Sign out" variant="link" onPress={logout} />
          <Button title="Privacy" variant="link" color={c.muted} onPress={() => router.push("/privacy")} />
          <Button title="Terms" variant="link" color={c.muted} onPress={() => router.push("/terms")} />
        </View>
        <View style={{ paddingHorizontal: 18, paddingVertical: 12, borderTopWidth: 1, borderColor: c.line }}>
          <DeleteAccount />
        </View>
      </Card>
    </Screen>
  );
}
