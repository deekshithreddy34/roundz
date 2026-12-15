import { router } from "expo-router";
import { useAuth } from "@/auth/AuthProvider";
import { useNow } from "@/lib/clock";
import { useRoom } from "@/live/useRoom";
import { RoomBody } from "@/room/RoomBody";
import { useSessionTheme } from "@/theme/ThemeProvider";

const nav = {
  toYou: () => router.navigate("/you"),
  toLetters: () => router.navigate("/letters"),
  toChat: (id: string) => router.push({ pathname: "/chat/[id]", params: { id } }),
};

/** The live table. All of it renders from the server's snapshot (see RoomBody). */
export default function Tonight() {
  const { me } = useAuth();
  const { next } = useSessionTheme();
  const room = useRoom();
  const now = useNow(250);
  if (!me) return null;
  return <RoomBody me={me} next={next} now={now} {...room} nav={nav} />;
}
