/* Chat: history over HTTP, live messages over Socket.IO, and the send flow. */
import { act, fireEvent, screen } from "@testing-library/react-native";
import { router, useLocalSearchParams } from "expo-router";
import type { Conversation, Message } from "@/api";
import { api } from "@/api/client";
import Chat, { icebreakers } from "@/app/chat/[id]";
import { send } from "@/live/socket";
import { makeMe, mockRoutes, renderApp } from "./helpers";

jest.mock("@/api/client");
jest.mock("@/live/socket");

const { resetFakeSocket, serverEmit } = jest.requireMock<typeof import("@/live/__mocks__/socket")>("@/live/socket");
const sendMock = send as jest.Mock;

const partner = { id: "u2", firstName: "Ravi", username: "ravi.k", age: 27, bio: null, photos: ["/api/photos/a"] };
const msg = (id: string, senderId: string, body: string, matchId = "m1"): Message => ({ id, matchId, senderId, body, createdAt: new Date().toISOString() });

beforeEach(() => {
  resetFakeSocket();
  (api as jest.Mock).mockReset();
  sendMock.mockReset();
  sendMock.mockResolvedValue({ ok: true });
  (useLocalSearchParams as jest.Mock).mockReturnValue({ id: "m1" });
});

async function chat(conv: Conversation) {
  mockRoutes({ "GET /matches/m1/messages": conv });
  await renderApp(<Chat />, { me: makeMe() });
  await screen.findByText("@ravi.k");
}

const bodies = () => screen.queryAllByTestId("message").map((m) => m.props.children);

it("loads the history and shows the partner's name, age and @username", async () => {
  await chat({ partner, messages: [msg("1", "u2", "Hello Asha"), msg("2", "me", "Hi Ravi")] });
  expect(screen.getByText("Ravi, 27")).toBeTruthy();
  expect(bodies()).toEqual(["Hello Asha", "Hi Ravi"]);
});

it("an empty chat offers icebreakers that fill the box", async () => {
  await chat({ partner, messages: [] });
  expect(screen.getByTestId("chat-empty")).toBeTruthy();
  await fireEvent.press(screen.getByText(icebreakers[0]!));
  expect(screen.getByLabelText("Message").props.value).toBe(icebreakers[0]);
});

it("sends over the socket with chat:send, clears the box, and shows the message when the server echoes it", async () => {
  await chat({ partner, messages: [] });
  const send = screen.getByLabelText("Send");
  expect(send.props.accessibilityState.disabled).toBe(true);

  await fireEvent.changeText(screen.getByLabelText("Message"), "  Coffee on Sunday?  ");
  await fireEvent.press(screen.getByLabelText("Send"));
  expect(sendMock).toHaveBeenCalledWith("chat:send", { matchId: "m1", body: "Coffee on Sunday?" });
  expect(screen.getByLabelText("Message").props.value).toBe("");

  await act(async () => serverEmit("chat:message", msg("3", "me", "Coffee on Sunday?")));
  expect(bodies()).toEqual(["Coffee on Sunday?"]);
  // the same message twice (e.g. after a reconnect) shows once
  await act(async () => serverEmit("chat:message", msg("3", "me", "Coffee on Sunday?")));
  expect(bodies()).toEqual(["Coffee on Sunday?"]);
});

it("a failed send shows the server's reason and puts the text back", async () => {
  await chat({ partner, messages: [] });
  sendMock.mockResolvedValueOnce({ ok: false, error: "This chat is closed" });
  await fireEvent.changeText(screen.getByLabelText("Message"), "Hello?");
  await fireEvent.press(screen.getByLabelText("Send"));
  expect(screen.getByText("This chat is closed")).toBeTruthy();
  expect(screen.getByLabelText("Message").props.value).toBe("Hello?");
});

it("only shows live messages for this match", async () => {
  await chat({ partner, messages: [] });
  await act(async () => serverEmit("chat:message", msg("9", "u3", "wrong chat", "m2")));
  await act(async () => serverEmit("chat:message", msg("10", "u2", "right chat")));
  expect(bodies()).toEqual(["right chat"]);
});

it("closes when the match goes away (a block by either person)", async () => {
  await chat({ partner, messages: [] });
  mockRoutes({ "GET /matches/m1/messages": new Error("Not found") });
  await act(async () => serverEmit("matches:changed"));
  expect(router.replace).toHaveBeenCalledWith("/letters");
});
