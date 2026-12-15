import { Redirect } from "expo-router";
import { Tabs } from "expo-router/tabs";
import { isMember, useAuth } from "@/auth/AuthProvider";
import { Chat, User, Users } from "@/components/Icons";
import { useColors } from "@/theme/ThemeProvider";
import { fonts } from "@/theme/tokens";

/** Member navigation, like the website's bottom tab bar: Tonight, Letters, You. */
export default function TabsLayout() {
  const c = useColors();
  const { me, loading } = useAuth();
  if (!loading && !isMember(me)) return <Redirect href="/join" />;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: c.accent,
        tabBarInactiveTintColor: c.muted,
        tabBarStyle: { backgroundColor: c.surface, borderTopColor: c.line },
        tabBarLabelStyle: { fontFamily: fonts.mono, fontSize: 10, letterSpacing: 1.2, textTransform: "uppercase" },
        sceneStyle: { backgroundColor: c.bg },
      }}
    >
      <Tabs.Screen name="tonight" options={{ title: "Tonight", tabBarIcon: ({ color }) => <Users size={22} color={color} /> }} />
      <Tabs.Screen name="letters" options={{ title: "Letters", tabBarIcon: ({ color }) => <Chat size={22} color={color} /> }} />
      <Tabs.Screen name="you" options={{ title: "You", tabBarIcon: ({ color }) => <User size={22} color={color} /> }} />
    </Tabs>
  );
}
