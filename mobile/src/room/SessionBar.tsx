import { View } from "react-native";
import type { RoomState } from "@/api";
import { Clock } from "@/components/Icons";
import { Body, Card, Mono } from "@/components/ui";
import { mmss } from "@/lib/format";
import { useColors } from "@/theme/ThemeProvider";

export const ROOM_SIZE = 10;

/** Ten seats, filled for each person at the table. */
export function SeatMeter({ count }: { count: number }) {
  const c = useColors();
  return (
    <View accessible accessibilityLabel={`${count} of ${ROOM_SIZE} seats taken`} style={{ flexDirection: "row", gap: 3 }}>
      {Array.from({ length: ROOM_SIZE }, (_, i) => (
        <View key={i} style={{ width: 9, height: 7, borderRadius: 1, backgroundColor: i < count ? c.accent : "transparent", borderWidth: i < count ? 0 : 1, borderColor: c.line }} />
      ))}
    </View>
  );
}

/** Table number, seats, and time left in the session (website: Room → session status). */
export function SessionBar({ state, now }: { state: RoomState; now: number }) {
  const c = useColors();
  if (!state.session) return null;
  const start = new Date(state.session.startsAt).getTime();
  const end = new Date(state.session.endsAt).getTime();
  const endsIn = end - now;
  if (state.phase === "NOT_STARTED" || state.phase === "NO_SESSION" || endsIn <= 0) return null;
  const progress = Math.max(0, Math.min(1, (now - start) / (end - start)));
  return (
    <Card style={{ paddingVertical: 12, paddingHorizontal: 16, gap: 10 }} testID="session-bar">
      {state.room ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Mono size={11} color={c.text}>
            Table {state.room.id.padStart(2, "0")}
          </Mono>
          <SeatMeter count={state.room.memberCount} />
          <Body size={13} muted>
            {state.room.memberCount} here
          </Body>
        </View>
      ) : (
        <Mono size={11} color={c.text}>
          Not seated yet
        </Mono>
      )}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Clock size={15} color={c.muted} />
        <View style={{ flex: 1, height: 4, backgroundColor: c.tint, overflow: "hidden" }}>
          <View style={{ height: 4, width: `${progress * 100}%`, backgroundColor: c.accent }} />
        </View>
        <Mono size={11} upper={false}>
          {mmss(endsIn)} left
        </Mono>
      </View>
    </Card>
  );
}
