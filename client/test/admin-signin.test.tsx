import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { mockFetch } from "./helpers";

const native = { value: false, platform: "web" };
vi.mock("@capacitor/core", () => ({
  Capacitor: { isNativePlatform: () => native.value, getPlatform: () => native.platform },
}));
const store = new Map<string, string>();
vi.mock("@capacitor/preferences", () => ({
  Preferences: {
    get: async ({ key }: { key: string }) => ({ value: store.get(key) ?? null }),
    set: async ({ key, value }: { key: string; value: string }) => void store.set(key, value),
    remove: async ({ key }: { key: string }) => void store.delete(key),
  },
}));
const social = vi.hoisted(() => ({ initialize: vi.fn(async () => {}), login: vi.fn() }));
vi.mock("@capgo/capacitor-social-login", () => ({ SocialLogin: social }));
const auth = { me: null, loading: false, refresh: vi.fn(async () => {}), logout: vi.fn() };
vi.mock("../src/auth", () => ({ useAuth: () => auth }));

import { Reports } from "../src/pages/AdminReports";
import { SignIn } from "../src/components/SignIn";

beforeEach(() => {
  native.value = false;
  native.platform = "web";
  store.clear();
  social.login.mockReset();
  auth.refresh.mockClear();
});

const person = (id: string, firstName: string) => ({ id, firstName, email: `${firstName}@x.com`, bio: null, status: "APPROVED", photos: ["/p1", "/p2", "/p3"] });
const report = {
  id: "r1", reason: "HARASSMENT", details: "He was rude", status: "OPEN", adminNote: null, createdAt: "2026-12-01T10:00:00Z",
  reporter: person("a", "Ana"), reported: person("b", "Ben"), timesReported: 2,
  intros: [{ from: "a", text: "Hello Ben" }, { from: "b", text: "Hey" }],
  messages: [{ senderId: "b", body: "rude message", createdAt: "2026-12-01T10:05:00Z" }],
};

describe("admin reports", () => {
  it("shows the report with letters, messages and repeat count", async () => {
    mockFetch({ "GET /admin/reports": [report] });
    render(<Reports />);
    expect(await screen.findByText("Harassment")).toBeInTheDocument();
    expect(screen.getByText("Reported 2 times")).toBeInTheDocument();
    expect(screen.getByText("He was rude")).toBeInTheDocument();
    expect(screen.getByText("Hello Ben")).toBeInTheDocument();
    expect(screen.getByText("rude message")).toBeInTheDocument();
  });

  it("dismisses with a note", async () => {
    let rows = [report];
    const { calls } = mockFetch({ "GET /admin/reports": () => rows, "PATCH /admin/reports/r1": () => ((rows = []), { ok: true }) });
    render(<Reports />);
    await userEvent.type(await screen.findByLabelText("Note for your records"), "not enough");
    await userEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(await screen.findByText("No reports to review.")).toBeInTheDocument();
    expect(calls.find((c) => c.method === "PATCH")!.body).toEqual({ action: "DISMISS", note: "not enough" });
  });

  it("asks before suspending", async () => {
    const { calls } = mockFetch({ "GET /admin/reports": [report], "PATCH /admin/reports/r1": { ok: true } });
    render(<Reports />);
    await userEvent.click(await screen.findByRole("button", { name: "Suspend Ben" }));
    expect(calls.some((c) => c.method === "PATCH")).toBe(false);
    await userEvent.click(screen.getByRole("button", { name: "Yes, suspend" }));
    await waitFor(() => expect(calls.find((c) => c.method === "PATCH")?.body).toEqual({ action: "SUSPEND" }));
  });

  it("switches between to review, actioned and dismissed", async () => {
    const { calls } = mockFetch({ "GET /admin/reports": [] });
    render(<Reports />);
    await screen.findByText("No reports to review.");
    await userEvent.click(within(screen.getByRole("tablist")).getByRole("tab", { name: "Dismissed" }));
    await screen.findByText("Nothing here yet.");
    expect(calls.at(-1)!.url).toContain("status=DISMISSED");
  });
});

describe("sign-in", () => {
  it("on Android: uses the phone's Google sign-in and keeps the token", async () => {
    native.value = true;
    native.platform = "android";
    social.login.mockResolvedValue({ provider: "google", result: { idToken: "google-id" } });
    const { calls } = mockFetch({ "POST /auth/google": { ok: true, token: "app-token" } });
    render(<SignIn />);
    expect(screen.queryByRole("button", { name: "Continue with Apple" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Continue with Google" }));
    await waitFor(() => expect(auth.refresh).toHaveBeenCalled());
    expect(calls[0]!.body).toEqual({ credential: "google-id", app: true });
    expect(store.get("rz_token")).toBe("app-token");
  });

  it("on iPhone: also offers Apple sign-in", async () => {
    native.value = true;
    native.platform = "ios";
    social.login.mockResolvedValue({ provider: "apple", result: { idToken: "apple-id", profile: { givenName: "Ravi" } } });
    const { calls } = mockFetch({ "POST /auth/apple": { ok: true, token: "app-token" } });
    render(<SignIn />);
    await userEvent.click(screen.getByRole("button", { name: "Continue with Apple" }));
    await waitFor(() => expect(auth.refresh).toHaveBeenCalled());
    expect(calls[0]!.body).toEqual({ identityToken: "apple-id", firstName: "Ravi", app: true });
  });

  it("stays quiet when the person closes the sign-in sheet", async () => {
    native.value = true;
    native.platform = "android";
    social.login.mockRejectedValue(new Error("User cancelled"));
    render(<SignIn />);
    await userEvent.click(screen.getByRole("button", { name: "Continue with Google" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Continue with Google" })).toBeEnabled());
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows a server error", async () => {
    native.value = true;
    native.platform = "android";
    social.login.mockResolvedValue({ provider: "google", result: { idToken: "google-id" } });
    mockFetch({ "POST /auth/google": new Response(JSON.stringify({ error: "Google sign-in failed" }), { status: 401 }) });
    render(<SignIn />);
    await userEvent.click(screen.getByRole("button", { name: "Continue with Google" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Google sign-in failed");
    expect(store.has("rz_token")).toBe(false);
  });

  it("on the website: uses Google's web button, not the app buttons", () => {
    render(<SignIn />);
    expect(screen.queryByRole("button", { name: "Continue with Google" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Continue with Apple" })).toBeNull();
  });
});
