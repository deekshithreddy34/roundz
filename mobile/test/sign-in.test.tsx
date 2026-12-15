/* Native sign-in sends the same requests as the Capacitor app (client/src/components/NativeSignIn.tsx). */
import { fireEvent, screen } from "@testing-library/react-native";
import { Platform } from "react-native";
import { GoogleSignin } from "@react-native-google-signin/google-signin";
import * as AppleAuthentication from "expo-apple-authentication";
import * as SecureStore from "expo-secure-store";
import { ApiError } from "@/api";
import { api } from "@/api/client";
import { emailSignInEnabled } from "@/api/config";
import { SignInButtons } from "@/components/join/SignInButtons";
import { makeMe, mockRoutes, renderApp } from "./helpers";

jest.mock("@/api/client");
jest.mock("@/live/socket");

const signIn = GoogleSignin.signIn as jest.Mock;
const appleSignIn = AppleAuthentication.signInAsync as jest.Mock;
const originalOS = Platform.OS;

beforeEach(() => {
  (api as jest.Mock).mockReset();
  signIn.mockReset();
  appleSignIn.mockReset();
});
afterEach(() => {
  Object.defineProperty(Platform, "OS", { value: originalOS, configurable: true });
});

function signedInRoutes(bodies: Record<string, unknown>) {
  mockRoutes({
    "POST /auth/google": (b: unknown) => ((bodies.google = b), { ok: true, token: "tok-g" }),
    "POST /auth/apple": (b: unknown) => ((bodies.apple = b), { ok: true, token: "tok-a" }),
    "GET /auth/media-token": { token: "mt" },
    "GET /me": makeMe({ profileComplete: false, status: "PENDING" }),
  });
}

it("Google: sends the ID token as { credential, app: true } and keeps the login token in secure storage", async () => {
  const bodies: Record<string, unknown> = {};
  signedInRoutes(bodies);
  signIn.mockResolvedValue({ type: "success", data: { idToken: "google-id-token" } });
  await renderApp(<SignInButtons />);
  await fireEvent.press(screen.getByText("Continue with Google"));
  expect(bodies.google).toEqual({ credential: "google-id-token", app: true });
  expect(SecureStore.setItemAsync).toHaveBeenCalledWith("rz_token", "tok-g");
});

it("Google on Android checks Play services first", async () => {
  Object.defineProperty(Platform, "OS", { value: "android", configurable: true });
  signedInRoutes({});
  signIn.mockResolvedValue({ type: "success", data: { idToken: "t" } });
  await renderApp(<SignInButtons />);
  expect(screen.queryByText("Continue with Apple")).toBeNull();
  await fireEvent.press(screen.getByText("Continue with Google"));
  expect(GoogleSignin.hasPlayServices).toHaveBeenCalled();
});

it("closing the Google sheet shows nothing", async () => {
  signIn.mockResolvedValue({ type: "cancelled", data: null });
  await renderApp(<SignInButtons />);
  await fireEvent.press(screen.getByText("Continue with Google"));
  expect(screen.queryByRole("alert")).toBeNull();
  expect(api).not.toHaveBeenCalled();
});

it("a Google setup error shows its code; a server refusal shows the server's words", async () => {
  signIn.mockRejectedValueOnce(Object.assign(new Error("DEVELOPER_ERROR"), { code: "10" }));
  await renderApp(<SignInButtons />);
  await fireEvent.press(screen.getByText("Continue with Google"));
  expect(screen.getByText("DEVELOPER_ERROR [10]")).toBeTruthy();

  signIn.mockResolvedValueOnce({ type: "success", data: { idToken: "t" } });
  mockRoutes({ "POST /auth/google": new ApiError(401, "Google sign-in failed") });
  await fireEvent.press(screen.getByText("Continue with Google"));
  expect(screen.getByText("Google sign-in failed")).toBeTruthy();
});

it("Apple (iPhone): sends { identityToken, firstName, app: true }", async () => {
  Object.defineProperty(Platform, "OS", { value: "ios", configurable: true });
  const bodies: Record<string, unknown> = {};
  signedInRoutes(bodies);
  appleSignIn.mockResolvedValue({ identityToken: "apple-jwt", fullName: { givenName: "Asha" } });
  await renderApp(<SignInButtons />);
  await fireEvent.press(screen.getByText("Continue with Apple"));
  expect(bodies.apple).toEqual({ identityToken: "apple-jwt", firstName: "Asha", app: true });
});

it("cancelling Apple shows nothing", async () => {
  Object.defineProperty(Platform, "OS", { value: "ios", configurable: true });
  appleSignIn.mockRejectedValue(Object.assign(new Error("canceled"), { code: "ERR_REQUEST_CANCELED" }));
  await renderApp(<SignInButtons />);
  await fireEvent.press(screen.getByText("Continue with Apple"));
  expect(screen.queryByRole("alert")).toBeNull();
});

it("email sign-in stays hidden unless EXPO_PUBLIC_EMAIL_SIGNIN=true", () => {
  expect(emailSignInEnabled(undefined)).toBe(false);
  expect(emailSignInEnabled("false")).toBe(false);
  expect(emailSignInEnabled("1")).toBe(false);
  expect(emailSignInEnabled("true")).toBe(true);
});
