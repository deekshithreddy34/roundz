import { afterEach, describe, expect, it } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { serverNow, setClockOffset, syncClock } from "../src/clock";
import { Countdown } from "../src/components/Countdown";

afterEach(() => setClockOffset(0));

const MIN = 60_000;

describe("the server clock", () => {
  it("corrects a device clock that is behind, using the server's time from a reply", () => {
    const sentAt = Date.now();
    // The server says it's 8 minutes later than this device thinks.
    syncClock(Date.now() + 8 * MIN, sentAt);
    expect(Math.abs(serverNow() - (Date.now() + 8 * MIN))).toBeLessThan(1000);
  });

  it("ignores a missing server time", () => {
    syncClock(Number.NaN, Date.now());
    expect(Math.abs(serverNow() - Date.now())).toBeLessThan(50);
  });
});

describe("the countdown", () => {
  it("shows a session as live when the server says it has started, even if this device's clock is behind", () => {
    // The device is 8 minutes slow; by the server, the session began 3 minutes ago.
    const real = Date.now() + 8 * MIN;
    const startsAt = new Date(real - 3 * MIN).toISOString();
    const endsAt = new Date(real + 57 * MIN).toISOString();
    render(<Countdown startsAt={startsAt} endsAt={endsAt} />);
    expect(screen.queryByText("Live now")).not.toBeInTheDocument(); // still trusting the device

    act(() => setClockOffset(8 * MIN)); // the server's time arrives
    expect(screen.getByText("Live now")).toBeInTheDocument();
  });
});
