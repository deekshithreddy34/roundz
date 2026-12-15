/*
 * Countdowns run on the server's clock, not the phone's. Each test sets the phone's clock wrong and checks
 * that what's shown follows the server's `serverNow`.
 */
import { act, screen } from "@testing-library/react-native";
import { api } from "@/api/client";
import Tonight from "@/app/(tabs)/tonight";
import { Countdown } from "@/components/Countdown";
import { clockOffset, resetClock, serverNow, setClockOffset, syncClock } from "@/lib/clock";
import { fetchNextSession } from "@/theme/ThemeProvider";
import { HOUR, liveRound, makeMe, mockRoutes, nextSession, renderApp, roomState } from "./helpers";

jest.mock("@/api/client");
jest.mock("@/live/socket");

const { resetFakeSocket, serverEmit } = jest.requireMock<typeof import("@/live/__mocks__/socket")>("@/live/socket");

const SERVER = Date.UTC(2026, 11, 18, 14, 0, 0); // the real time, by the server
const MIN = 60_000;

beforeEach(() => {
  resetClock();
  resetFakeSocket();
  (api as jest.Mock).mockReset();
  jest.useFakeTimers();
});
afterEach(() => jest.useRealTimers());

const part = (unit: string) => screen.getByTestId(`countdown-${unit}`).props.children as string;

describe("the offset", () => {
  it("takes the server's time as halfway through the request", () => {
    syncClock(1_000_000, 10_000, 10_400); // asked at 10 000, answered at 10 400 (device ms)
    expect(clockOffset()).toBe(1_000_000 + 200 - 10_400);
  });

  it("ignores network jitter under 250 ms", () => {
    setClockOffset(5_000);
    setClockOffset(5_200);
    expect(clockOffset()).toBe(5_000);
    setClockOffset(-3_000);
    expect(clockOffset()).toBe(-3_000);
  });

  it("serverNow() is the device clock plus the offset", () => {
    jest.setSystemTime(SERVER + 10 * MIN);
    setClockOffset(-10 * MIN);
    expect(serverNow()).toBe(SERVER);
  });
});

describe("with the phone's clock 10 minutes fast", () => {
  beforeEach(() => jest.setSystemTime(SERVER + 10 * MIN));

  it("/sessions/next corrects it, so a session 5 minutes away isn't shown as live", async () => {
    const startsAt = new Date(SERVER + 5 * MIN);
    mockRoutes({ "GET /sessions/next": { ...nextSession(startsAt), serverNow: SERVER } });
    await fetchNextSession();
    await renderApp(<Countdown startsAt={startsAt.toISOString()} endsAt={new Date(SERVER + 2 * HOUR).toISOString()} />);
    expect(screen.queryByText("Live now")).toBeNull();
    expect([part("hours"), part("mins"), part("secs")]).toEqual(["00", "05", "00"]);

    await act(async () => {
      jest.advanceTimersByTime(61_000);
    });
    expect([part("mins"), part("secs")]).toEqual(["03", "59"]);
  });

  it("uncorrected, the same phone would wrongly say it's live (the bug this prevents)", async () => {
    const startsAt = new Date(SERVER + 5 * MIN);
    await renderApp(<Countdown startsAt={startsAt.toISOString()} endsAt={new Date(SERVER + 2 * HOUR).toISOString()} />);
    expect(screen.getByText("Live now")).toBeTruthy();
  });
});

describe("with the phone's clock 2 hours slow", () => {
  beforeEach(() => jest.setSystemTime(SERVER - 2 * HOUR));

  it("Tonight's countdown follows the live snapshot's serverNow", async () => {
    await renderApp(<Tonight />, { me: makeMe(), next: nextSession(new Date(SERVER - MIN)) });
    const startsAt = new Date(SERVER + 30 * MIN);
    await act(async () =>
      serverEmit("state", {
        ...roomState("NOT_STARTED", {}, SERVER),
        session: { id: "s1", startsAt: startsAt.toISOString(), endsAt: new Date(startsAt.getTime() + 2 * HOUR).toISOString() },
      }),
    );
    await act(async () => {
      jest.advanceTimersByTime(300);
    });
    expect([part("days"), part("hours"), part("mins")]).toEqual(["00", "00", "29"]);
  });

  it("the round timer shows the seconds left by the server's clock", async () => {
    await renderApp(<Tonight />, { me: makeMe(), next: nextSession(new Date(SERVER - MIN)) });
    await act(async () => serverEmit("state", roomState("ROUND", { round: liveRound({ endsAt: new Date(SERVER + 42_000).toISOString() }, SERVER) }, SERVER)));
    await act(async () => {
      jest.advanceTimersByTime(300);
    });
    expect(screen.getByTestId("timer-text").props.children).toMatch(/^0:4[12]$/);
  });
});
