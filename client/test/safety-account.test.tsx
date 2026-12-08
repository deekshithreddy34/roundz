import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { fail, mockFetch } from "./helpers";

const auth = { me: null as any, loading: false, refresh: vi.fn(async () => {}), logout: vi.fn(async () => {}) };
vi.mock("../src/auth", () => ({ useAuth: () => auth }));
vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => false, getPlatform: () => "web" } }));

import { SafetyButton } from "../src/components/SafetyDialog";
import { BlockedList } from "../src/components/BlockedList";
import { DeleteAccount } from "../src/components/DeleteAccount";
import { ProfileForm } from "../src/components/ProfileForm";
import { Privacy, Terms } from "../src/pages/Legal";

beforeEach(() => {
  auth.me = null;
  auth.refresh.mockClear();
  auth.logout.mockClear();
});

describe("report or block", () => {
  it("blocks after confirming", async () => {
    const onDone = vi.fn();
    const { calls } = mockFetch({ "POST /blocks": { ok: true } });
    render(<SafetyButton userId="u2" name="Raj" roundId="r1" onDone={onDone} />);
    await userEvent.click(screen.getByRole("button", { name: /Report or block/ }));
    await userEvent.click(screen.getByRole("button", { name: /^Block/ }));
    expect(screen.getByRole("heading", { name: "Block Raj?" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Block" }));
    expect(await screen.findByRole("heading", { name: "Raj is blocked" })).toBeInTheDocument();
    expect(calls[0]!.body).toEqual({ userId: "u2" });
    await userEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(onDone).toHaveBeenCalledWith("blocked");
  });

  it("reports with a reason and details, linked to the round", async () => {
    const onDone = vi.fn();
    const { calls } = mockFetch({ "POST /reports": { ok: true } });
    render(<SafetyButton userId="u2" name="Raj" roundId="r1" matchId="m1" onDone={onDone} />);
    await userEvent.click(screen.getByRole("button", { name: /Report or block/ }));
    await userEvent.click(screen.getByRole("button", { name: /something's wrong/ }));
    const send = screen.getByRole("button", { name: "Send report" });
    expect(send).toBeDisabled(); // needs a reason
    await userEvent.click(screen.getByLabelText("Rude, threatening or harassing"));
    await userEvent.type(screen.getByLabelText(/More details/), "Said awful things");
    await userEvent.click(send);
    expect(await screen.findByRole("heading", { name: "Thanks for telling us" })).toBeInTheDocument();
    expect(calls[0]!.body).toEqual({ userId: "u2", reason: "HARASSMENT", details: "Said awful things", roundId: "r1", matchId: "m1" });
    await userEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(onDone).toHaveBeenCalledWith("reported");
  });

  it("shows an error and stays open if it fails", async () => {
    mockFetch({ "POST /blocks": fail(400, "You can only block someone you've met") });
    render(<SafetyButton userId="u2" name="Raj" />);
    await userEvent.click(screen.getByRole("button", { name: /Report or block/ }));
    await userEvent.click(screen.getByRole("button", { name: /^Block/ }));
    await userEvent.click(screen.getByRole("button", { name: "Block" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("You can only block someone you've met");
  });

  it("closes with Escape without doing anything", async () => {
    const { calls } = mockFetch({});
    render(<SafetyButton userId="u2" name="Raj" />);
    await userEvent.click(screen.getByRole("button", { name: /Report or block/ }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(calls).toHaveLength(0);
  });
});

describe("blocked list", () => {
  it("lists blocked people and unblocks", async () => {
    let rows = [{ id: "u2", firstName: "Raj", blockedAt: "2026-12-01T00:00:00Z" }];
    const { calls } = mockFetch({
      "GET /blocks": () => rows,
      "DELETE /blocks/u2": () => ((rows = []), { ok: true }),
    });
    render(<BlockedList />);
    expect(await screen.findByText("Raj")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Unblock" }));
    expect(await screen.findByText("You haven't blocked anyone.")).toBeInTheDocument();
    expect(calls.some((c) => c.method === "DELETE")).toBe(true);
  });
});

describe("delete account", () => {
  it("only deletes after typing DELETE, then signs out", async () => {
    const { calls } = mockFetch({ "DELETE /me": { ok: true } });
    render(<DeleteAccount />);
    await userEvent.click(screen.getByRole("button", { name: "Delete my account" }));
    const go = screen.getByRole("button", { name: "Delete forever" });
    expect(go).toBeDisabled();
    await userEvent.type(screen.getByLabelText("Type DELETE to confirm"), "delete");
    expect(go).toBeDisabled();
    await userEvent.clear(screen.getByLabelText("Type DELETE to confirm"));
    await userEvent.type(screen.getByLabelText("Type DELETE to confirm"), "DELETE");
    await userEvent.click(go);
    await waitFor(() => expect(auth.logout).toHaveBeenCalled());
    expect(calls[0]!.body).toEqual({ confirm: "DELETE" });
  });

  it("can be cancelled", async () => {
    render(<DeleteAccount />);
    await userEvent.click(screen.getByRole("button", { name: "Delete my account" }));
    await userEvent.click(screen.getByRole("button", { name: "Keep my account" }));
    expect(screen.getByRole("button", { name: "Delete my account" })).toBeInTheDocument();
  });

  it("shows an error and keeps the account if it fails", async () => {
    mockFetch({ "DELETE /me": fail(500, "Something went wrong") });
    render(<DeleteAccount />);
    await userEvent.click(screen.getByRole("button", { name: "Delete my account" }));
    await userEvent.type(screen.getByLabelText("Type DELETE to confirm"), "DELETE");
    await userEvent.click(screen.getByRole("button", { name: "Delete forever" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong");
    expect(auth.logout).not.toHaveBeenCalled();
  });
});

describe("sign-up form", () => {
  it("sends name, @username, date of birth, gender, who they'd like to meet and bio", async () => {
    auth.me = { firstName: "Asha", username: null, birthDate: null, gender: null, interestedIn: null, bio: null };
    const { calls } = mockFetch({
      "GET /me/username-check": { username: "asha.k", available: true, error: null },
      "PUT /me/profile": { ok: true },
    });
    render(<ProfileForm />);
    expect(screen.getByLabelText("First name")).toHaveValue("Asha");
    await userEvent.type(screen.getByLabelText("Username"), "asha.k");
    expect(await screen.findByText("Available")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Date of birth"), "2001-04-09");
    await userEvent.click(screen.getByLabelText("Woman"));
    await userEvent.click(screen.getByLabelText("Men"));
    await userEvent.type(screen.getByLabelText(/A few lines about you/), "Hiking");
    await userEvent.click(screen.getByRole("button", { name: /Continue/ }));
    await waitFor(() => expect(auth.refresh).toHaveBeenCalled());
    expect(calls.find((c) => c.method === "PUT")!.body).toEqual({
      firstName: "Asha", username: "asha.k", birthDate: "2001-04-09", gender: "WOMAN", interestedIn: "MEN", bio: "Hiking",
    });
  });

  it("says when a username is taken", async () => {
    auth.me = { firstName: "Asha", username: null, birthDate: null, gender: null, interestedIn: null, bio: null };
    mockFetch({ "GET /me/username-check": { username: "uppi__", available: false, error: "That username is taken" } });
    render(<ProfileForm />);
    await userEvent.type(screen.getByLabelText("Username"), "@Uppi__");
    expect(await screen.findByText("That username is taken")).toBeInTheDocument();
  });

  it("shows what's missing", async () => {
    auth.me = { firstName: "", gender: null, interestedIn: null, bio: null };
    mockFetch({ "PUT /me/profile": fail(400, "Enter your first name") });
    render(<ProfileForm />);
    await userEvent.click(screen.getByRole("button", { name: /Continue/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Enter your first name");
  });
});

describe("privacy and terms", () => {
  it("explain what's collected, who sees it, and how to delete", () => {
    render(<MemoryRouter><Privacy /></MemoryRouter>);
    expect(screen.getByRole("heading", { name: "Privacy" })).toBeInTheDocument();
    expect(screen.getByText(/Your exact location: nobody/)).toBeInTheDocument();
    expect(screen.getByText(/Delete your account from your profile/)).toBeInTheDocument();
  });

  it("set the age limit and the rules", () => {
    render(<MemoryRouter><Terms /></MemoryRouter>);
    expect(screen.getByText("You must be 18 or older.")).toBeInTheDocument();
    expect(screen.getByText(/No harassment/)).toBeInTheDocument();
  });
});
