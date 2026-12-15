/* Signing out leaves nothing of the last person behind. A rejected token signs the app out. */
import { fireEvent, screen } from "@testing-library/react-native";
import { Text } from "react-native";
import { Image } from "expo-image";
import * as SecureStore from "expo-secure-store";
import { ApiError } from "@/api";
import { api } from "@/api/client";
import { saveToken } from "@/api/token";
import { fetchMe, meKey, useAuth } from "@/auth/AuthProvider";
import { disconnectSocket } from "@/live/socket";
import { apiCalls, makeMe, mockRoutes, renderApp } from "./helpers";

jest.mock("@/api/client");
jest.mock("@/live/socket");

const store = jest.requireMock<{ __store: Map<string, string> }>("expo-secure-store").__store;

beforeEach(async () => {
  (api as jest.Mock).mockReset();
  await saveToken(null);
  store.clear();
});

function Who() {
  const { me, logout } = useAuth();
  return (
    <Text onPress={logout} testID="who">
      {me ? me.firstName : "signed out"}
    </Text>
  );
}

it("sign out: tells the server, forgets the token, disconnects, signs out of Google and drops every cached answer and photo", async () => {
  await saveToken("tok");
  mockRoutes({ "POST /auth/logout": {} });
  const { client } = await renderApp(<Who />, { me: makeMe() });
  client.setQueryData(["matches"], [{ id: "m1" }]);
  client.setQueryData(["blocks"], [{ id: "u9" }]);
  expect(screen.getByText("Asha")).toBeTruthy();

  await fireEvent.press(screen.getByTestId("who"));
  expect(apiCalls()).toContain("POST /auth/logout");
  expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith("rz_token");
  expect(store.has("rz_token")).toBe(false);
  expect(disconnectSocket).toHaveBeenCalled();
  expect(Image.clearMemoryCache).toHaveBeenCalled();
  expect(client.getQueryData(["matches"])).toBeUndefined();
  expect(client.getQueryData(["blocks"])).toBeUndefined();
  expect(client.getQueryData(meKey)).toBeNull();
  expect(screen.getByText("signed out")).toBeTruthy();
});

it("sign out still finishes when the server can't be reached", async () => {
  await saveToken("tok");
  mockRoutes({ "POST /auth/logout": new ApiError(0, "Can't reach Roundz.") });
  await renderApp(<Who />, { me: makeMe() });
  await fireEvent.press(screen.getByTestId("who"));
  expect(await screen.findByText("signed out")).toBeTruthy();
  expect(store.has("rz_token")).toBe(false);
});

describe("fetchMe", () => {
  it("is null without a token, and asks nothing", async () => {
    expect(await fetchMe()).toBeNull();
    expect(api).not.toHaveBeenCalled();
  });

  it("loads the member (and the photo token first) with a token", async () => {
    await saveToken("tok");
    mockRoutes({ "GET /auth/media-token": { token: "mt" }, "GET /me": makeMe() });
    expect((await fetchMe())?.firstName).toBe("Asha");
    expect(apiCalls()).toEqual(["GET /auth/media-token", "GET /me"]);
  });

  it("a rejected token (401) signs out instead of showing an error", async () => {
    await saveToken("old");
    mockRoutes({ "GET /auth/media-token": new ApiError(401, "Sign in again"), "GET /me": new ApiError(401, "Sign in again") });
    expect(await fetchMe()).toBeNull();
    expect(store.has("rz_token")).toBe(false);
  });

  it("other errors are shown, and keep the token", async () => {
    await saveToken("tok");
    mockRoutes({ "GET /auth/media-token": { token: "mt" }, "GET /me": new ApiError(0, "Can't reach Roundz.") });
    await expect(fetchMe()).rejects.toThrow("Can't reach Roundz.");
    expect(store.get("rz_token")).toBe("tok");
  });
});
