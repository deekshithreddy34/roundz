/* Letters: everyone you both said yes to. */
import { act, fireEvent, screen } from "@testing-library/react-native";
import { router } from "expo-router";
import type { MatchRow } from "@/api";
import { api } from "@/api/client";
import Letters from "@/app/(tabs)/letters";
import { makeMe, mockRoutes, renderApp } from "./helpers";

jest.mock("@/api/client");
jest.mock("@/live/socket");

const { resetFakeSocket, serverEmit } = jest.requireMock<typeof import("@/live/__mocks__/socket")>("@/live/socket");

const partner = (id: string, firstName: string) => ({ id, firstName, username: null, age: 27, bio: null, photos: [`/api/photos/${id}`] });
const row = (id: string, p: ReturnType<typeof partner>, last: MatchRow["lastMessage"] = null): MatchRow => ({ id, createdAt: new Date().toISOString(), partner: p, lastMessage: last });

beforeEach(() => {
  resetFakeSocket();
  (api as jest.Mock).mockReset();
});

it("empty: no letters yet, and a way to Tonight", async () => {
  mockRoutes({ "GET /matches": [] });
  await renderApp(<Letters />, { me: makeMe() });
  expect(await screen.findByTestId("letters-empty")).toBeTruthy();
  await fireEvent.press(screen.getByText("Take a seat tonight"));
  expect(router.navigate).toHaveBeenCalledWith("/tonight");
});

it("splits fresh matches (write first) from conversations, and marks whose turn it is", async () => {
  const ravi = partner("u2", "Ravi");
  const meera = partner("u3", "Meera");
  const kabir = partner("u4", "Kabir");
  mockRoutes({
    "GET /matches": [
      row("m1", ravi),
      row("m2", meera, { body: "See you Sunday", senderId: "u3", createdAt: new Date().toISOString() }),
      row("m3", kabir, { body: "Ha, same", senderId: "me", createdAt: new Date().toISOString() }),
    ],
  });
  await renderApp(<Letters />, { me: makeMe() });
  expect(await screen.findByText("Freshly sealed · 1")).toBeTruthy();
  expect(screen.getByLabelText("Write first to Ravi")).toBeTruthy();
  expect(screen.getByText("See you Sunday")).toBeTruthy();
  expect(screen.getByText(/You: /)).toBeTruthy();
  expect(screen.getAllByLabelText("Your turn to reply")).toHaveLength(1);

  await fireEvent.press(screen.getByLabelText("Letters with Meera"));
  expect(router.push).toHaveBeenCalledWith({ pathname: "/chat/[id]", params: { id: "m2" } });
});

it("reloads when the server says matches changed", async () => {
  let list: MatchRow[] = [];
  mockRoutes({ "GET /matches": () => list });
  await renderApp(<Letters />, { me: makeMe() });
  await screen.findByTestId("letters-empty");
  list = [row("m1", partner("u2", "Ravi"))];
  await act(async () => serverEmit("matches:changed"));
  expect(await screen.findByLabelText("Write first to Ravi")).toBeTruthy();
});

it("shows a load error", async () => {
  mockRoutes({ "GET /matches": new Error("Can't reach Roundz. Check your connection.") });
  await renderApp(<Letters />, { me: makeMe() });
  expect(await screen.findByText("Can't reach Roundz. Check your connection.")).toBeTruthy();
});
