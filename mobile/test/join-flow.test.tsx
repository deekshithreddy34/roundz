/* The join stepper: sign in → about you → 3 photos → review, plus "Better photos" and "Not this time". */
import { fireEvent, screen } from "@testing-library/react-native";
import { router } from "expo-router";
import { ApiError } from "@/api";
import { api } from "@/api/client";
import { JoinScreen } from "@/components/join/JoinScreen";
import { apiCalls, HOUR, makeMe, mockRoutes, nextSession, renderApp } from "./helpers";

jest.mock("@/api/client");
jest.mock("@/live/socket");

beforeEach(() => (api as jest.Mock).mockReset());

const step = () => screen.getByLabelText(/^Step \d of 4/).props.accessibilityLabel as string;

it("signed out: the headline, step 1 and the Google button; no email sign-in unless switched on", async () => {
  await renderApp(<JoinScreen />, { me: null });
  expect(screen.getByText(/Write a letter\./)).toBeTruthy();
  expect(screen.getByText("Then decide.")).toBeTruthy();
  expect(step()).toBe("Step 1 of 4: Sign in");
  expect(screen.getByText("Continue with Google")).toBeTruthy();
  expect(screen.queryByLabelText("Email")).toBeNull();
  expect(screen.queryByText("Sign out")).toBeNull();
  // honesty rule: never claim letters are written before seeing photos
  expect(screen.queryByText(/before seeing/i)).toBeNull();
});

it("Privacy and Terms open their pages", async () => {
  await renderApp(<JoinScreen />, { me: null });
  await fireEvent.press(screen.getByText("Privacy"));
  expect(router.push).toHaveBeenCalledWith("/privacy");
  await fireEvent.press(screen.getByText("Terms"));
  expect(router.push).toHaveBeenCalledWith("/terms");
});

it("signed in without a profile: step 2, About you, and a way to sign out", async () => {
  await renderApp(<JoinScreen />, { me: makeMe({ profileComplete: false, status: "PENDING", photos: [] }) });
  expect(step()).toBe("Step 2 of 4: About you");
  expect(screen.getByText("A little about you")).toBeTruthy();
  expect(screen.getByLabelText("Username")).toBeTruthy();
  expect(screen.getByText(/Signed in as asha@example.com/)).toBeTruthy();
  expect(screen.getByText("Sign out")).toBeTruthy();
});

it("profile done, fewer than 3 photos: step 3, Add your best three", async () => {
  await renderApp(<JoinScreen />, { me: makeMe({ status: "PENDING", photos: [{ id: "p1", url: "/api/photos/p1" }] }) });
  expect(step()).toBe("Step 3 of 4: Photos");
  expect(screen.getByText("Add your best three")).toBeTruthy();
  expect(screen.getByText("1 of 3 added")).toBeTruthy();
  expect(screen.queryByText("Send for review again")).toBeNull();
});

it("3 photos, pending: step 4, in review, with the member's session", async () => {
  const startsAt = new Date(Date.now() + 26 * HOUR);
  await renderApp(<JoinScreen />, { me: makeMe({ status: "PENDING" }), next: nextSession(startsAt) });
  expect(step()).toBe("Step 4 of 4: Review");
  expect(screen.getByText("You're on the list, Asha.")).toBeTruthy();
  expect(screen.getByText("In review")).toBeTruthy();
});

describe("Better photos (CHANGES_REQUESTED)", () => {
  const changes = (n = 3) => makeMe({ status: "CHANGES_REQUESTED", reviewNote: "Please add a photo without sunglasses.", photos: makeMe().photos.slice(0, n) });

  it("shows the team's note and sends for review again", async () => {
    mockRoutes({ "POST /me/resubmit": {}, "GET /me": makeMe({ status: "PENDING" }), "GET /auth/media-token": { token: "mt" } });
    await renderApp(<JoinScreen />, { me: changes() });
    expect(screen.getByText("Let's update your photos")).toBeTruthy();
    expect(screen.getByText("A note from the team")).toBeTruthy();
    expect(screen.getByText("Please add a photo without sunglasses.")).toBeTruthy();
    await fireEvent.press(screen.getByText("Send for review again"));
    expect(apiCalls()).toContain("POST /me/resubmit");
  });

  it("can't resend with fewer than 3 photos", async () => {
    await renderApp(<JoinScreen />, { me: changes(2) });
    await fireEvent.press(screen.getByText("Send for review again"));
    expect(apiCalls()).not.toContain("POST /me/resubmit");
  });

  it("shows the server's error", async () => {
    mockRoutes({ "POST /me/resubmit": new ApiError(400, "Add 3 photos first") });
    await renderApp(<JoinScreen />, { me: changes() });
    await fireEvent.press(screen.getByText("Send for review again"));
    expect(await screen.findByText("Add 3 photos first")).toBeTruthy();
  });
});

it("REJECTED: Not this time", async () => {
  await renderApp(<JoinScreen />, { me: makeMe({ status: "REJECTED" }) });
  expect(screen.getByText("Not this time")).toBeTruthy();
  expect(screen.getByText("Sign out")).toBeTruthy();
});
