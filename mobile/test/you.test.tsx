/* You: bio, where you spend your days, optional location, blocked list, delete account, sign out. */
import { fireEvent, screen } from "@testing-library/react-native";
import { router } from "expo-router";
import * as Location from "expo-location";
import * as SecureStore from "expo-secure-store";
import { api } from "@/api/client";
import { saveToken } from "@/api/token";
import You from "@/app/(tabs)/you";
import { LOCATION_OFF } from "@/components/profile/LocationEditor";
import { apiCalls, makeMe, mockRoutes, renderApp } from "./helpers";

jest.mock("@/api/client");
jest.mock("@/live/socket");

const base = {
  "GET /blocks": [{ id: "u9", firstName: "Karan", blockedAt: new Date().toISOString() }],
  "GET /me": makeMe(),
  "GET /auth/media-token": { token: "mt" },
};

beforeEach(async () => {
  (api as jest.Mock).mockReset();
  await saveToken("tok"); // signed in, so refreshing the profile keeps you signed in
  (Location.requestForegroundPermissionsAsync as jest.Mock).mockResolvedValue({ status: "granted" });
});

async function you(routes: Record<string, unknown> = {}, me = makeMe()) {
  mockRoutes({ ...base, ...routes });
  return renderApp(<You />, { me });
}

it("shows the profile, how a partner sees it, and the account rows", async () => {
  await you();
  expect(screen.getByText("@asha")).toBeTruthy();
  expect(screen.getByText("How your round partner sees you")).toBeTruthy();
  expect(screen.getByText("Approved member")).toBeTruthy();
  expect(screen.getByText("Woman")).toBeTruthy();
  expect(screen.getByText("Men")).toBeTruthy();
  expect(screen.getByText("asha@example.com")).toBeTruthy();
  await fireEvent.press(screen.getByText("Privacy"));
  expect(router.push).toHaveBeenCalledWith("/privacy");
  await fireEvent.press(screen.getByText("Terms"));
  expect(router.push).toHaveBeenCalledWith("/terms");
});

it("saves the bio with PUT /me/bio", async () => {
  let body: unknown;
  await you({ "PUT /me/bio": (b: unknown) => ((body = b), {}) });
  await fireEvent.changeText(screen.getByLabelText("Your bio"), "Fountain pens and long walks.");
  await fireEvent.press(screen.getByText("Save bio"));
  expect(body).toEqual({ bio: "Fountain pens and long walks." });
});

it("saves where you spend your days, suggesting names others use", async () => {
  let body: unknown;
  await you({
    "GET /places?kind=WORK&q=Inf": ["Infosys", "Infosys, Whitefield"],
    "PUT /me/place": (b: unknown) => ((body = b), {}),
  });
  await fireEvent.press(screen.getByLabelText("Work"));
  await fireEvent.changeText(screen.getByLabelText("Place name"), "Inf");
  await fireEvent.press(await screen.findByText("Infosys, Whitefield"));
  expect(screen.getByLabelText("Place name").props.value).toBe("Infosys, Whitefield");
  await fireEvent.press(screen.getByText("Save"));
  expect(body).toEqual({ kind: "WORK", name: "Infosys, Whitefield" });
});

it("location is optional: asks permission, sends the coordinates once, and never displays them", async () => {
  let body: unknown;
  await you({ "PUT /me/location": (b: unknown) => ((body = b), {}) });
  await fireEvent.press(screen.getByText("Use my current location"));
  expect(await screen.findByText("Location saved")).toBeTruthy();
  expect(body).toEqual({ lat: 17.4, lng: 78.5 });
  expect(screen.queryByText(/17\.4|78\.5/)).toBeNull();
});

it("location: says how to turn it on when permission is refused, and sends nothing", async () => {
  (Location.requestForegroundPermissionsAsync as jest.Mock).mockResolvedValue({ status: "denied" });
  await you();
  await fireEvent.press(screen.getByText("Use my current location"));
  expect(screen.getByText(LOCATION_OFF)).toBeTruthy();
  expect(apiCalls()).not.toContain("PUT /me/location");
});

it("location can be removed", async () => {
  await you({ "DELETE /me/location": {} }, makeMe({ locationAt: new Date().toISOString() }));
  expect(screen.getByText("Update to where I am now")).toBeTruthy();
  await fireEvent.press(screen.getAllByText("Remove").at(-1)!);
  expect(apiCalls()).toContain("DELETE /me/location");
});

it("lists blocked people and unblocks", async () => {
  await you({ "DELETE /blocks/u9": {} });
  await fireEvent.press(await screen.findByLabelText("Unblock Karan"));
  expect(apiCalls()).toContain("DELETE /blocks/u9");
});

it("deletes the account only after typing DELETE, then signs out", async () => {
  let body: unknown;
  await you({ "DELETE /me": (b: unknown) => ((body = b), {}), "POST /auth/logout": {} });
  await fireEvent.press(screen.getByText("Delete my account"));
  await fireEvent.press(screen.getByText("Delete forever"));
  expect(apiCalls()).not.toContain("DELETE /me");

  await fireEvent.changeText(screen.getByLabelText("Type DELETE to confirm"), "DELETE");
  await fireEvent.press(screen.getByText("Delete forever"));
  expect(body).toEqual({ confirm: "DELETE" });
  expect(apiCalls()).toContain("POST /auth/logout");
  expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith("rz_token");
});
