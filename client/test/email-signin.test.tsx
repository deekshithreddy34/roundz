import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const refresh = vi.fn(async () => {});
vi.mock("../src/auth", () => ({ useAuth: () => ({ refresh }) }));
const native = vi.hoisted(() => ({ on: false, saveToken: vi.fn(async () => {}) }));
vi.mock("../src/platform", () => ({ isNative: () => native.on, saveToken: native.saveToken }));
const api = vi.hoisted(() => vi.fn());
vi.mock("../src/api", () => ({ api }));

import { EmailSignIn, emailSignInEnabled } from "../src/components/EmailSignIn";

beforeEach(() => {
  api.mockReset();
  refresh.mockClear();
  native.on = false;
  native.saveToken.mockClear();
});

describe("email sign-in switch", () => {
  it("is hidden unless VITE_EMAIL_SIGNIN is exactly \"true\"", () => {
    expect(emailSignInEnabled({})).toBe(false);
    expect(emailSignInEnabled({ VITE_EMAIL_SIGNIN: "false" })).toBe(false);
    expect(emailSignInEnabled({ VITE_EMAIL_SIGNIN: "1" })).toBe(false);
    expect(emailSignInEnabled({ VITE_EMAIL_SIGNIN: "true" })).toBe(true);
  });
});

describe("email sign-in form", () => {
  it("asks for an email, then signs in with the code from it", async () => {
    api.mockResolvedValueOnce({ ok: true }).mockResolvedValueOnce({ ok: true });
    render(<EmailSignIn />);
    await userEvent.type(screen.getByLabelText(/use your email/i), "Priya@Example.com");
    await userEvent.click(screen.getByRole("button", { name: "Email me a code" }));
    expect(api).toHaveBeenCalledWith("/auth/email/start", { method: "POST", body: { email: "Priya@Example.com" } });
    expect(await screen.findByText(/We sent a code to priya@example.com/)).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText("6-digit code"), "12a3456");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(api).toHaveBeenLastCalledWith("/auth/email/verify", { method: "POST", body: { email: "Priya@Example.com", code: "123456", app: false } });
    expect(refresh).toHaveBeenCalled();
  });

  it("keeps the login token in the phone app", async () => {
    native.on = true;
    api.mockResolvedValueOnce({ ok: true }).mockResolvedValueOnce({ ok: true, token: "t0k" });
    render(<EmailSignIn />);
    await userEvent.type(screen.getByLabelText(/use your email/i), "a@b.co");
    await userEvent.click(screen.getByRole("button", { name: "Email me a code" }));
    await userEvent.type(await screen.findByLabelText("6-digit code"), "654321");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(native.saveToken).toHaveBeenCalledWith("t0k");
  });

  it("shows the server's message when the code is wrong", async () => {
    api.mockResolvedValueOnce({ ok: true }).mockRejectedValueOnce(new Error("That code isn't right. Check the email and try again."));
    render(<EmailSignIn />);
    await userEvent.type(screen.getByLabelText(/use your email/i), "a@b.co");
    await userEvent.click(screen.getByRole("button", { name: "Email me a code" }));
    await userEvent.type(await screen.findByLabelText("6-digit code"), "000000");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("That code isn't right");
    expect(refresh).not.toHaveBeenCalled();
  });
});
