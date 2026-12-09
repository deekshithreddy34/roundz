import { useEffect, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { api } from "./api";
import { apiBase, isNative, withPhotoLinks } from "./platform";

let socket: Socket | null = null;

/**
 * One shared connection. Locally it goes through the dev proxy with the login cookie.
 * In production VITE_SOCKET_URL points straight at the API server, and the socket
 * proves who you are with a short-lived token fetched from /api (same site, so the cookie works).
 */
const SOCKET_URL = (import.meta.env.VITE_SOCKET_URL as string | undefined) || (isNative() ? apiBase() : undefined);

export function getSocket(): Socket {
  socket ??= SOCKET_URL
    ? io(SOCKET_URL, {
        autoConnect: false,
        transports: ["websocket"],
        auth: (cb) => {
          api<{ token: string }>("/auth/socket-token")
            .then((d) => cb({ token: d.token ?? "" }))
            .catch(() => cb({ token: "" }));
        },
      })
    : io({ autoConnect: false, withCredentials: true });
  if (!socket.connected && !socket.active) socket.connect();
  return socket;
}

/** Closes the live connection (on sign out), so the next person starts fresh. */
export function disconnectSocket() {
  socket?.disconnect();
  socket = null;
}

/** `waiting`: "someone in mind" asked for a chair at a table that has none free yet. */
export type Ack = { ok: boolean; error?: string; waiting?: boolean };

export function send(event: string, payload: unknown = {}): Promise<Ack> {
  return new Promise((resolve) => {
    getSocket()
      .timeout(8_000)
      .emit(event, payload, (err: Error | null, res: Ack) => resolve(err ? { ok: false, error: "No answer from the server. Try again." } : res));
  });
}

export type RoomState = {
  phase: "NO_SESSION" | "NOT_STARTED" | "OUTSIDE" | "WAITING" | "ROUND" | "ENDED";
  serverNow: number;
  session: { id: string; startsAt: string; endsAt: string } | null;
  room: { id: string; memberCount: number } | null;
  round: {
    id: string;
    stage: "INTRO" | "SWIPE";
    endsAt: string;
    stageMs: number;
    partner: { id: string; firstName: string; age: number | null; bio: string | null; place: import("./api").Place | null; distance: string | null; photos: string[] };
    myIntro: string | null;
    partnerIntroDone: boolean;
    partnerIntro: string | null;
    myVote: "LIKE" | "PASS" | null;
  } | null;
};

export type RoundResult = {
  roundId: string;
  outcome: "MATCH" | "NO_MATCH" | "EXPIRED";
  matchId?: string;
  partnerName: string;
  partnerLeft: boolean;
};

/** Live room state from the server. The page renders only from this, so a refresh puts you back where you were. */
export function useRoom() {
  const [state, setState] = useState<RoomState | null>(null);
  const [offset, setOffset] = useState(0);
  const [result, setResult] = useState<RoundResult | null>(null);
  const [connError, setConnError] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const s = getSocket();
    const onState = (st: RoomState) => {
      setOffset(st.serverNow - Date.now());
      setState(withPhotoLinks(st));
    };
    const onConnect = () => {
      setConnected(true);
      setConnError(null);
    };
    // Someone sat down or left your table: only the head count changes.
    const onCount = ({ roomId, memberCount }: { roomId: string; memberCount: number }) =>
      setState((prev) => (prev?.room?.id === roomId ? { ...prev, room: { ...prev.room, memberCount } } : prev));
    const onDisconnect = () => setConnected(false);
    const onError = (e: Error) =>
      setConnError(e.message === "not_allowed" ? "Only approved members can join rooms." : "Connection lost. Reconnecting…");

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

  return { state, offset, result, clearResult: () => setResult(null), connected, connError };
}

/** Current time on the server's clock, ticking. */
export function useServerNow(offset: number, intervalMs = 250) {
  const [now, setNow] = useState(() => Date.now() + offset);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now() + offset), intervalMs);
    return () => clearInterval(id);
  }, [offset, intervalMs]);
  return now;
}
