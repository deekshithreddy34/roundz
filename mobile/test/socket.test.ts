/* The live connection: socket-token auth, reconnecting when the app returns to the foreground, acks. */
import { AppState } from "react-native";
import { io } from "socket.io-client";
import { api } from "@/api/client";
import { disconnectSocket, getSocket, send } from "@/live/socket";
import { applyRoomCount, connectionMessage } from "@/live/useRoom";
import { roomState } from "./helpers";

jest.mock("@/api/client");

type Ack = (err: Error | null, res?: unknown) => void;
const mockSocket = {
  connected: false,
  active: false,
  connect: jest.fn(),
  disconnect: jest.fn(),
  emitted: [] as { event: string; payload: unknown; ack: Ack }[],
  timeout: jest.fn(() => ({ emit: (event: string, payload: unknown, ack: Ack) => mockSocket.emitted.push({ event, payload, ack }) })),
};
jest.mock("socket.io-client", () => ({ io: jest.fn(() => mockSocket) }));

let appStateHandler: ((s: string) => void) | null = null;
const remove = jest.fn();

beforeEach(() => {
  disconnectSocket();
  jest.clearAllMocks();
  mockSocket.connected = false;
  mockSocket.emitted = [];
  jest.spyOn(AppState, "addEventListener").mockImplementation((_t, fn) => {
    appStateHandler = fn as (s: string) => void;
    return { remove } as never;
  });
});

it("connects once to the API server over websocket, authenticating with GET /auth/socket-token before each connect", async () => {
  getSocket();
  getSocket();
  expect(io).toHaveBeenCalledTimes(1);
  const [url, opts] = (io as jest.Mock).mock.calls[0];
  expect(url).toBe("https://roundz-api.onrender.com");
  expect(opts.transports).toEqual(["websocket"]);

  (api as jest.Mock).mockResolvedValueOnce({ token: "sock-tok" });
  const auth = await new Promise((resolve) => opts.auth(resolve));
  expect(api).toHaveBeenCalledWith("/auth/socket-token");
  expect(auth).toEqual({ token: "sock-tok" });

  (api as jest.Mock).mockRejectedValueOnce(new Error("401"));
  expect(await new Promise((resolve) => opts.auth(resolve))).toEqual({ token: "" });
});

it("reconnects as soon as the app comes back to the foreground (the server holds the seat for 20 s)", () => {
  getSocket();
  mockSocket.connect.mockClear();
  appStateHandler!("background");
  expect(mockSocket.connect).not.toHaveBeenCalled();
  appStateHandler!("active");
  expect(mockSocket.connect).toHaveBeenCalledTimes(1);

  // already connected: nothing to do
  mockSocket.connected = true;
  appStateHandler!("background");
  appStateHandler!("active");
  expect(mockSocket.connect).toHaveBeenCalledTimes(1);
});

it("sign out closes the connection and stops listening to the app state", () => {
  getSocket();
  disconnectSocket();
  expect(mockSocket.disconnect).toHaveBeenCalled();
  expect(remove).toHaveBeenCalled();
  getSocket();
  expect(io).toHaveBeenCalledTimes(2); // a fresh socket for the next person
});

it("send() waits for the server's answer, and turns a timeout into { ok: false }", async () => {
  const p1 = send("room:join", { near: "ravi" });
  expect(mockSocket.timeout).toHaveBeenCalledWith(8_000);
  mockSocket.emitted[0]!.ack(null, { ok: true, waiting: true });
  expect(await p1).toEqual({ ok: true, waiting: true });

  const p2 = send("room:leave");
  expect(mockSocket.emitted[1]!.payload).toEqual({});
  mockSocket.emitted[1]!.ack(new Error("timeout"));
  expect(await p2).toEqual({ ok: false, error: "No answer from the server. Try again." });
});

it("room:count changes only the head count of your own table", () => {
  const st = roomState("WAITING");
  expect(applyRoomCount(st, { roomId: "3", memberCount: 9 })?.room?.memberCount).toBe(9);
  expect(applyRoomCount(st, { roomId: "other", memberCount: 9 })).toBe(st);
  expect(applyRoomCount(null, { roomId: "3", memberCount: 9 })).toBeNull();
});

it("explains a refused connection", () => {
  expect(connectionMessage(new Error("not_allowed"))).toBe("Only approved members can join rooms.");
  expect(connectionMessage(new Error("xhr poll error"))).toBe("Connection lost. Reconnecting…");
});
