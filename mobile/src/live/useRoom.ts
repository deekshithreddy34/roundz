import { useEffect, useState } from "react";
import type { RoomState, RoundResult } from "@/api";
import { setClockOffset } from "@/lib/clock";
import { getSocket } from "./socket";

/** Someone sat down or left your table: only the head count changes. */
export function applyRoomCount(prev: RoomState | null, { roomId, memberCount }: { roomId: string; memberCount: number }): RoomState | null {
  return prev?.room?.id === roomId ? { ...prev, room: { ...prev.room, memberCount } } : prev;
}

export const connectionMessage = (e: Error) =>
  e.message === "not_allowed" ? "Only approved members can join rooms." : "Connection lost. Reconnecting…";

/**
 * Live room state from the server. The Tonight screen renders only from this, so reopening the app
 * (or reconnecting after the background) puts you back on the same screen and timer.
 */
export function useRoom() {
  const [state, setState] = useState<RoomState | null>(null);
  const [result, setResult] = useState<RoundResult | null>(null);
  const [connError, setConnError] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const s = getSocket();
    const onState = (st: RoomState) => {
      setClockOffset(st.serverNow - Date.now());
      setState(st);
    };
    const onConnect = () => {
      setConnected(true);
      setConnError(null);
    };
    const onCount = (c: { roomId: string; memberCount: number }) => setState((prev) => applyRoomCount(prev, c));
    const onDisconnect = () => setConnected(false);
    const onError = (e: Error) => setConnError(connectionMessage(e));

    s.on("state", onState);
    s.on("round:ended", setResult);
    s.on("room:count", onCount);
    s.on("connect", onConnect);
    s.on("disconnect", onDisconnect);
    s.on("connect_error", onError);
    if (s.connected) onConnect();
    return () => {
      s.off("state", onState);
      s.off("round:ended", setResult);
      s.off("room:count", onCount);
      s.off("connect", onConnect);
      s.off("disconnect", onDisconnect);
      s.off("connect_error", onError);
    };
  }, []);

  return { state, result, clearResult: () => setResult(null), connected, connError };
}
