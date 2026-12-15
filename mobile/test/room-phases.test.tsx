/*
 * Tonight renders only from the server's `state` snapshot. Each test pushes fake snapshots through the
 * fake socket and checks the screen, from NO_SESSION through every phase to ENDED.
 */
import { act, fireEvent, screen } from "@testing-library/react-native";
import { router } from "expo-router";
import * as Haptics from "expo-haptics";
import Tonight from "@/app/(tabs)/tonight";
import { send } from "@/live/socket";
import { resetClock } from "@/lib/clock";
import { liveRound, makeMe, nextSession, renderApp, roomState } from "./helpers";

jest.mock("@/api/client");
jest.mock("@/live/socket");

const sendMock = send as jest.Mock;
const { resetFakeSocket, serverEmit } = jest.requireMock<typeof import("@/live/__mocks__/socket")>("@/live/socket");

beforeEach(() => {
  resetFakeSocket();
  resetClock();
  sendMock.mockReset();
  sendMock.mockResolvedValue({ ok: true });
});

async function tonight(me = makeMe(), next = nextSession(new Date(Date.now() - 60_000))) {
  return renderApp(<Tonight />, { me, next });
}

const push = (st: unknown) => act(async () => serverEmit("state", st));

describe("before the live snapshot", () => {
  it("keeps pending members out", async () => {
    await tonight(makeMe({ status: "PENDING" }));
    expect(screen.getByTestId("members-only")).toBeTruthy();
    expect(screen.getByText("Rooms are open to approved members.")).toBeTruthy();
  });

  it("sends approved members without 3 photos to add them", async () => {
    await tonight(makeMe({ photos: [{ id: "p1", url: "/api/photos/p1" }] }));
    expect(screen.getByText("Add 3 photos to join a room.")).toBeTruthy();
    await fireEvent.press(screen.getByText("Add photos"));
    expect(router.navigate).toHaveBeenCalledWith("/you");
  });

  it("shows the schedule's countdown from /sessions/next while the socket is still connecting", async () => {
    await tonight(makeMe(), nextSession());
    expect(screen.getByTestId("phase-not-started")).toBeTruthy();
    expect(screen.getByText("Doors open in")).toBeTruthy();
  });

  it("says when nothing is scheduled", async () => {
    await tonight(makeMe(), nextSession(undefined, undefined, { session: null, upcoming: [] }));
    expect(screen.getByTestId("phase-no-session")).toBeTruthy();
  });

  it("shows 'Finding your table…' during a live session until the first snapshot, then the server's words if it refuses", async () => {
    await tonight();
    expect(screen.getByTestId("phase-connecting")).toBeTruthy();
    await act(async () => serverEmit("connect_error", new Error("not_allowed")));
    expect(screen.getByText("Only approved members can join rooms.")).toBeTruthy();
  });
});

describe("every phase from the server's snapshot", () => {
  it("NO_SESSION", async () => {
    await tonight();
    await push(roomState("NO_SESSION"));
    expect(screen.getByTestId("phase-no-session")).toBeTruthy();
  });

  it("NOT_STARTED: countdown to the doors", async () => {
    await tonight();
    await push(roomState("NOT_STARTED"));
    expect(screen.getByTestId("phase-not-started")).toBeTruthy();
    expect(screen.getByTestId("countdown-hours").props.children).toBe("01");
  });

  it("OUTSIDE: take a seat, and the server's refusal is shown", async () => {
    await tonight();
    await push(roomState("OUTSIDE"));
    expect(screen.getByTestId("phase-outside")).toBeTruthy();
    expect(screen.queryByLabelText("Leave the table")).toBeNull();

    sendMock.mockResolvedValueOnce({ ok: false, error: "This session is full" });
    await fireEvent.press(screen.getByText("Take your seat"));
    expect(sendMock).toHaveBeenCalledWith("room:join", {});
    expect(screen.getByText("This session is full")).toBeTruthy();
  });

  it("OUTSIDE: someone in mind sends their username and waits for a chair at their table", async () => {
    jest.useFakeTimers();
    try {
      await tonight();
      await push(roomState("OUTSIDE"));
      await fireEvent.press(screen.getByText(/Have someone in mind\?/));
      await fireEvent.changeText(screen.getByLabelText("Their username"), "@Ravi.K ");
      expect(screen.getByText("Sit at their table")).toBeTruthy();

      sendMock.mockResolvedValueOnce({ ok: true, waiting: true });
      await fireEvent.press(screen.getByText("Sit at their table"));
      expect(sendMock).toHaveBeenCalledWith("room:join", { near: "Ravi.K" });
      expect(screen.getByTestId("phase-seeking")).toBeTruthy();
      expect(screen.getByText("@Ravi.K")).toBeTruthy();

      // asks again every 4 s while waiting
      sendMock.mockResolvedValueOnce({ ok: true, waiting: true });
      await act(async () => {
        jest.advanceTimersByTime(4_000);
      });
      expect(sendMock).toHaveBeenLastCalledWith("room:join", { near: "Ravi.K" });

      await fireEvent.press(screen.getByText("Take any seat instead"));
      expect(sendMock).toHaveBeenLastCalledWith("room:join", {});
      expect(screen.getByTestId("phase-outside")).toBeTruthy();
    } finally {
      jest.useRealTimers();
    }
  });

  it("WAITING: fresh paper, the seat count, and Leave", async () => {
    await tonight();
    await push(roomState("WAITING"));
    expect(screen.getByTestId("phase-waiting")).toBeTruthy();
    expect(screen.getByText("Fresh paper")).toBeTruthy();
    expect(screen.getByTestId("session-bar")).toBeTruthy();

    expect(screen.getByLabelText("6 of 10 seats taken")).toBeTruthy();
    await act(async () => serverEmit("room:count", { roomId: "3", memberCount: 9 }));
    expect(screen.getByLabelText("9 of 10 seats taken")).toBeTruthy();
    expect(screen.getByText("9 here")).toBeTruthy();

    await fireEvent.press(screen.getByLabelText("Leave the table"));
    expect(sendMock).toHaveBeenCalledWith("room:leave");
  });

  it("ROUND / INTRO: writes to the partner (name, age, place, distance) and seals the letter", async () => {
    await tonight();
    await push(roomState("ROUND", { round: liveRound() }));
    expect(screen.getByText("Dear Ravi,")).toBeTruthy();
    expect(screen.getByText("you're writing to Ravi")).toBeTruthy();
    expect(screen.getByText(/Under 5 km away/)).toBeTruthy();
    expect(screen.getByText(/Infosys/)).toBeTruthy();

    const box = screen.getByLabelText("Your letter to Ravi");
    expect(box.props.maxLength).toBe(500);
    const seal = screen.getByText("Seal and send");
    await fireEvent.press(seal);
    expect(sendMock).not.toHaveBeenCalled(); // empty letters can't be sent

    await fireEvent.changeText(box, "Hello from the other table.");
    expect(screen.getByTestId("letter-count").props.children.join("")).toBe("27/500");
    await fireEvent.press(screen.getByText("Seal and send"));
    expect(sendMock).toHaveBeenCalledWith("round:intro", { text: "Hello from the other table." });
    expect(Haptics.impactAsync).toHaveBeenCalled();

    // the server confirms: sealed, waiting for theirs
    await push(roomState("ROUND", { round: liveRound({ myIntro: "Hello from the other table." }) }));
    expect(screen.getByTestId("sealed-envelope")).toBeTruthy();
    expect(screen.getByText("Ravi is still writing. Both letters open at the same moment.")).toBeTruthy();
    await push(roomState("ROUND", { round: liveRound({ myIntro: "Hello", partnerIntroDone: true }) }));
    expect(screen.getByText("Both letters are sealed. Opening…")).toBeTruthy();
  });

  it("ROUND / INTRO: shows the server's error when sending fails", async () => {
    await tonight();
    await push(roomState("ROUND", { round: liveRound() }));
    sendMock.mockResolvedValueOnce({ ok: false, error: "Too late" });
    await fireEvent.changeText(screen.getByLabelText("Your letter to Ravi"), "Hi");
    await fireEvent.press(screen.getByText("Seal and send"));
    expect(screen.getByText("Too late")).toBeTruthy();
  });

  it("ROUND / SWIPE: letters open together, then a private Like or Pass", async () => {
    await tonight();
    const swipe = liveRound({ stage: "SWIPE", stageMs: 30_000, myIntro: "Hi Ravi", partnerIntroDone: true, partnerIntro: "Hi Asha, I make bowls." });
    await push(roomState("ROUND", { round: swipe }));
    expect(screen.getByTestId("vote-card")).toBeTruthy();
    // their letter arrives sealed, then opens
    expect(screen.getByTestId("their-envelope")).toBeTruthy();
    expect(await screen.findByTestId("their-letter", {}, { timeout: 3000 })).toBeTruthy();
    expect(screen.getByText("Hi Asha, I make bowls.")).toBeTruthy();

    await fireEvent.press(screen.getByLabelText("Like"));
    expect(sendMock).toHaveBeenCalledWith("round:vote", { choice: "LIKE" });
    expect(Haptics.selectionAsync).toHaveBeenCalled();

    await push(roomState("ROUND", { round: { ...swipe, myVote: "LIKE" } }));
    expect(screen.getByText("Your answer is sealed. Waiting for Ravi…")).toBeTruthy();
  });

  it("ROUND / SWIPE: Pass", async () => {
    await tonight();
    await push(roomState("ROUND", { round: liveRound({ stage: "SWIPE", stageMs: 30_000, myIntro: "x", partnerIntro: "y", partnerIntroDone: true }) }));
    await fireEvent.press(screen.getByLabelText("Pass"));
    expect(sendMock).toHaveBeenCalledWith("round:vote", { choice: "PASS" });
  });

  it("ENDED: last post, and a way to the letters", async () => {
    await tonight();
    await push(roomState("ENDED", { room: null }));
    expect(screen.getByTestId("phase-ended")).toBeTruthy();
    await fireEvent.press(screen.getByText("Read your letters"));
    expect(router.navigate).toHaveBeenCalledWith("/letters");
  });
});

describe("round results", () => {
  it("a match shows the wax seal, buzzes, and opens the chat", async () => {
    await tonight();
    await push(roomState("ROUND", { round: liveRound() }));
    await act(async () => serverEmit("round:ended", { roundId: "r1", outcome: "MATCH", partnerName: "Ravi", matchId: "m1", partnerLeft: false }));
    expect(screen.getByText("It's mutual.")).toBeTruthy();
    expect(screen.getByTestId("match-seal")).toBeTruthy();
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Success);

    await fireEvent.press(screen.getByText("Write to Ravi"));
    expect(router.push).toHaveBeenCalledWith({ pathname: "/chat/[id]", params: { id: "m1" } });
    expect(screen.queryByText("It's mutual.")).toBeNull();
  });

  it("'Back to the table' closes the match", async () => {
    await tonight();
    await push(roomState("WAITING"));
    await act(async () => serverEmit("round:ended", { roundId: "r1", outcome: "MATCH", partnerName: "Ravi", matchId: "m1", partnerLeft: false }));
    await fireEvent.press(screen.getByText("Back to the table"));
    expect(screen.queryByText("It's mutual.")).toBeNull();
  });

  it.each([
    [{ outcome: "NO_MATCH", partnerLeft: false }, "Not mutual with Ravi this time."],
    [{ outcome: "EXPIRED", partnerLeft: false }, "Time ran out with Ravi."],
    [{ outcome: "EXPIRED", partnerLeft: true }, "Ravi left the room."],
  ])("%o shows '%s' and then fresh paper", async (r, text) => {
    jest.useFakeTimers();
    try {
      await tonight();
      await push(roomState("WAITING"));
      await act(async () => serverEmit("round:ended", { roundId: "r1", partnerName: "Ravi", matchId: null, ...r }));
      expect(screen.getByText(new RegExp(text))).toBeTruthy();
      expect(screen.getByText("Fresh paper")).toBeTruthy();
      await act(async () => {
        jest.advanceTimersByTime(4_100);
      });
      expect(screen.queryByText(new RegExp(text))).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });
});

describe("connection", () => {
  it("keeps the screen and says it's reconnecting after a drop, then recovers", async () => {
    await tonight();
    await push(roomState("WAITING"));
    await act(async () => serverEmit("disconnect"));
    expect(screen.getByText("Reconnecting… your place in the room is kept.")).toBeTruthy();
    expect(screen.getByTestId("phase-waiting")).toBeTruthy();
    await act(async () => serverEmit("connect"));
    expect(screen.queryByText("Reconnecting… your place in the room is kept.")).toBeNull();
  });
});
