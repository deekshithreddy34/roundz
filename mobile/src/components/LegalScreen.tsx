import { Linking, View } from "react-native";
import { router } from "expo-router";
import { CONTACT, UPDATED, type LegalPage } from "@/content/legal";
import { useColors } from "@/theme/ThemeProvider";
import { ArrowLeft } from "./Icons";
import { Body, Button, Display, Eyebrow, Screen } from "./ui";

/** Privacy or Terms, laid out like the website's Legal page. */
export function LegalScreen({ page }: { page: LegalPage }) {
  const c = useColors();
  const other = page.title === "Privacy" ? "terms" : "privacy";
  return (
    <Screen
      header={
        <View style={{ paddingHorizontal: 12, paddingTop: 4 }}>
          <Button
            title="Back"
            variant="link"
            icon={<ArrowLeft size={18} color={c.accent} />}
            onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}
            style={{ flexDirection: "row", alignItems: "center", gap: 4 }}
          />
        </View>
      }
    >
      <Eyebrow>Last updated {UPDATED}</Eyebrow>
      <Display size={44} accessibilityRole="header">
        {page.title}
      </Display>
      {page.blocks.map((b, i) => {
        if ("h" in b)
          return (
            <Display key={i} size={24} accessibilityRole="header" style={{ marginTop: 10 }}>
              {b.h}
            </Display>
          );
        if ("p" in b) return <Body key={i}>{b.p}</Body>;
        return (
          <View key={i} style={{ gap: 8 }}>
            {b.ul.map((li) => (
              <View key={li} style={{ flexDirection: "row", gap: 10, paddingLeft: 4 }}>
                <Body>•</Body>
                <Body style={{ flex: 1 }}>{li}</Body>
              </View>
            ))}
          </View>
        );
      })}
      <Body size={14} muted style={{ paddingTop: 14 }}>
        Questions? Write to{" "}
        <Body size={14} color={c.accent} onPress={() => Linking.openURL(`mailto:${CONTACT}`)} style={{ textDecorationLine: "underline" }}>
          {CONTACT}
        </Body>
        . See also{" "}
        <Body size={14} color={c.accent} onPress={() => router.replace(`/${other}`)} style={{ textDecorationLine: "underline" }}>
          {page.title === "Privacy" ? "Terms" : "Privacy"}
        </Body>
        .
      </Body>
    </Screen>
  );
}
