import { AppState, type AppStateStatus } from "react-native";
import { io, type Socket } from "socket.io-client";
import { api, API_URL, type Ack } from "@/api";
import { DEMO, demoSend, demoSocket } from "@/demo/server";

/*
 * One shared Socket.IO connection to the API server, authenticated like the current app:
 * before every (re)connect it fetches a short-lived token from GET /api/auth/socket-token.
 *
 * Phones suspend apps in the background, which drops the connection. The server keeps your seat for
 * 20 seconds (RECONNECT_GRACE_MS), so as soon as the app comes back to the foreground we reconnect,
 * and the server's first `state` puts the screen back where it was.
 */

let socket: Socket | null = null;
let appState = AppState.currentState as AppStateStatus;
let appStateSub: { remove: () => void } | null = null;

function onAppState(next: AppStateStatus) {
  const cameBack = appState !== "active" && next === "active";
  appState = next;
  if (cameBack && socket && !socket.connected) socket.connect();
}

export function getSocket(): Socket {
  if (DEMO) return demoSocket as unknown as Socket;
  socket ??= io(API_URL, {
    autoConnect: false,
    transports: ["websocket"],
    reconnectionDelay: 500,
    reconnectionDelayMax: 4000,
    auth: (cb) => {
      api<{ token: string }>("/auth/socket-token")
        .then((d) => cb({ token: d.token ?? "" }))
        .catch(() => cb({ token: "" }));
    },
  });
  appStateSub ??= AppState.addEventListener("change", onAppState);
  if (!socket.connected && !socket.active) socket.connect();
  return socket;
}

/** Closes the live connection (on sign out), so the next person starts fresh. */
export function disconnectSocket() {
  socket?.disconnect();
  socket = null;
  appStateSub?.remove();
  appStateSub = null;
}

/** Emits with an acknowledgement. Never rejects: a lost answer becomes { ok: false, error }. */
export function send(event: string, payload: unknown = {}): Promise<Ack> {
  if (DEMO) return demoSend(event, payload);
  return new Promise((resolve) => {
    getSocket()
      .timeout(8_000)
      .emit(event, payload, (err: Error | null, res: Ack) => resolve(err ? { ok: false, error: "No answer from the server. Try again." } : res));
  });
}
