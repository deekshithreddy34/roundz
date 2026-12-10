import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";

/* Tonight before the live connection has answered: it should show the schedule, not a loader. */
const me = { id: "u1", firstName: "Asha", status: "APPROVED", photos: ["/a", "/b", "/c"], age: 22, isAdmin: false };
vi.mock("../src/auth", () => ({ useAuth: () => ({ me, loading: false, refresh: vi.fn(), logout: vi.fn() }) }));

const theme = vi.hoisted(() => ({ next: null as unknown }));
vi.mock("../src/theme", () => ({ useSessionTheme: () => ({ next: theme.next, theme: null, setPreview: () => {} }) }));

const room = vi.hoisted(() => ({ state: null as unknown, connError: null as string | null }));
vi.mock("../src/socket", () => ({
  useRoom: () => ({ state: room.state, offset: 0, result: null, clearResult: () => {}, connected: false, connError: room.connError }),
  useServerNow: () => Date.now(),
  send: vi.fn(async () => ({ ok: true })),
}));
vi.mock("../src/components/three", () => ({ RoomScene3D: () => null, HeartBurst3D: () => null, preload3D: () => {} }));

import Room from "../src/pages/Room";

const brief = (startsInMs: number, ages: { minAge?: number; maxAge?: number } = {}) => ({
  id: "s1",
  startsAt: new Date(Date.now() + startsInMs).toISOString(),
  endsAt: new Date(Date.now() + startsInMs + 3600_000).toISOString(),
  minAge: ages.minAge ?? null,
  maxAge: ages.maxAge ?? null,
});
const show = () => render(<MemoryRouter><Room /></MemoryRouter>);

beforeEach(() => {
  theme.next = null;
  room.state = null;
  room.connError = null;
});

describe("Tonight before the live connection answers", () => {
  it("says no session is scheduled right away", () => {
    theme.next = { session: null, upcoming: [], theme: {} };
    show();
    expect(screen.getByText("No session scheduled")).toBeInTheDocument();
    expect(screen.queryByText("Finding your table…")).not.toBeInTheDocument();
  });

  it("shows the countdown right away when a session is coming up", () => {
    const s = brief(2 * 3600_000);
    theme.next = { session: s, upcoming: [s], theme: {} };
    show();
    expect(screen.getByText("Doors open in")).toBeInTheDocument();
    expect(screen.queryByText("Finding your table…")).not.toBeInTheDocument();
  });

  it("only counts sessions for your age", () => {
    const older = brief(3600_000, { minAge: 30 });
    theme.next = { session: older, upcoming: [older], theme: {} };
    show();
    expect(screen.getByText("No session scheduled")).toBeInTheDocument();
  });

  it("shows the schedule even when the live connection fails", () => {
    const s = brief(3600_000);
    theme.next = { session: s, upcoming: [s], theme: {} };
    room.connError = "Connection lost. Reconnecting…";
    show();
    expect(screen.getByText("Doors open in")).toBeInTheDocument();
  });

  it("waits for the connection only once a session is live", () => {
    const s = brief(-60_000);
    theme.next = { session: s, upcoming: [s], theme: {} };
    show();
    expect(screen.getByText("Finding your table…")).toBeInTheDocument();
  });
});
