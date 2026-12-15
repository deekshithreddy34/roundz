/* Report and block, from the room and from chat, with the server's reasons. */
import { fireEvent, screen } from "@testing-library/react-native";
import { ApiError, type ReportReason } from "@/api";
import { api } from "@/api/client";
import { REPORT_REASONS, SafetyButton } from "@/components/SafetyButton";
import { mockRoutes, renderApp } from "./helpers";

jest.mock("@/api/client");
jest.mock("@/live/socket");

beforeEach(() => (api as jest.Mock).mockReset());

it("offers exactly the reasons the server accepts", () => {
  const serverReasons: ReportReason[] = ["FAKE_PROFILE", "INAPPROPRIATE", "HARASSMENT", "UNDERAGE", "SPAM", "OTHER"];
  expect(REPORT_REASONS.map(([v]) => v).sort()).toEqual([...serverReasons].sort());
});

it("reports from a round: reason, details, and the round id", async () => {
  let body: unknown;
  mockRoutes({ "POST /reports": (b: unknown) => ((body = b), {}) });
  await renderApp(<SafetyButton userId="u2" name="Ravi" roundId="r1" />);
  await fireEvent.press(screen.getByLabelText("Report or block"));
  await fireEvent.press(screen.getByLabelText("Report"));
  expect(screen.getByText("Report Ravi")).toBeTruthy();

  await fireEvent.press(screen.getByLabelText("Might be under 18"));
  await fireEvent.changeText(screen.getByLabelText("More details"), "  Said they're 16  ");
  await fireEvent.press(screen.getByText("Send report"));
  expect(body).toEqual({ userId: "u2", reason: "UNDERAGE", details: "Said they're 16", roundId: "r1", matchId: undefined });
  expect(screen.getByText("Thanks for telling us")).toBeTruthy();
});

it("can't send a report without a reason", async () => {
  await renderApp(<SafetyButton userId="u2" name="Ravi" roundId="r1" />);
  await fireEvent.press(screen.getByLabelText("Report or block"));
  await fireEvent.press(screen.getByLabelText("Report"));
  await fireEvent.press(screen.getByText("Send report"));
  expect(api).not.toHaveBeenCalled();
});

it("blocks from chat and closes it when done", async () => {
  let body: unknown;
  mockRoutes({ "POST /blocks": (b: unknown) => ((body = b), {}) });
  const onDone = jest.fn();
  await renderApp(<SafetyButton userId="u2" name="Ravi" matchId="m1" onDone={onDone} />);
  await fireEvent.press(screen.getByLabelText("Report or block"));
  await fireEvent.press(screen.getByLabelText("Block"));
  expect(screen.getByText("Block Ravi?")).toBeTruthy();
  await fireEvent.press(screen.getByText("Block"));
  expect(body).toEqual({ userId: "u2" });
  expect(screen.getByText("Ravi is blocked")).toBeTruthy();
  await fireEvent.press(screen.getByText("Done"));
  expect(onDone).toHaveBeenCalledWith("blocked");
});

it("shows the server's error", async () => {
  mockRoutes({ "POST /blocks": new ApiError(429, "Too many requests. Try again in a minute.") });
  await renderApp(<SafetyButton userId="u2" name="Ravi" />);
  await fireEvent.press(screen.getByLabelText("Report or block"));
  await fireEvent.press(screen.getByLabelText("Block"));
  await fireEvent.press(screen.getByText("Block"));
  expect(screen.getByText("Too many requests. Try again in a minute.")).toBeTruthy();
});
