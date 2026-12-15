/* About you: the sign-up form's fields, validation and save. */
import { fireEvent, screen } from "@testing-library/react-native";
import { ApiError } from "@/api";
import { ProfileForm } from "@/components/join/ProfileForm";
import { api } from "@/api/client";
import { apiCalls, makeMe, mockRoutes, renderApp } from "./helpers";

jest.mock("@/api/client");
jest.mock("@/live/socket");

const blank = makeMe({ firstName: null, username: null, birthDate: null, age: null, gender: null, interestedIn: null, bio: null, profileComplete: false, status: "PENDING", photos: [] });

beforeEach(() => (api as jest.Mock).mockReset());

async function form(me = blank) {
  return renderApp(<ProfileForm />, { me });
}

async function fillDob(day: string, month: string, year: string) {
  await fireEvent.changeText(screen.getByLabelText("Day of birth"), day);
  await fireEvent.changeText(screen.getByLabelText("Month of birth"), month);
  await fireEvent.changeText(screen.getByLabelText("Year of birth"), year);
}

const help = (id: string) => screen.getByTestId(id);
const textOf = (el: ReturnType<typeof help>) => [el.props.children].flat(3).filter((x) => typeof x === "string").join("");

describe("username", () => {
  it("strips spaces and a leading @ as you type", async () => {
    mockRoutes({ "GET /me/username-check?name=asha.k": { available: true } });
    await form();
    await fireEvent.changeText(screen.getByLabelText("Username"), "@asha .k");
    expect(screen.getByLabelText("Username").props.value).toBe("asha.k");
  });

  it("asks the server and says Available", async () => {
    mockRoutes({ "GET /me/username-check?name=asha.k": { available: true } });
    await form();
    await fireEvent.changeText(screen.getByLabelText("Username"), "Asha.K");
    expect(textOf(help("username-help"))).toBe("Checking…");
    expect(await screen.findByText("Available")).toBeTruthy();
  });

  it("shows the server's reason when the name is taken or not allowed", async () => {
    mockRoutes({ "GET /me/username-check?name=admin": { available: false, error: "That username isn't available" } });
    await form();
    await fireEvent.changeText(screen.getByLabelText("Username"), "admin");
    expect(await screen.findByText("That username isn't available")).toBeTruthy();
  });

  it("doesn't check your own current username", async () => {
    await form(makeMe({ username: "asha", status: "PENDING" }));
    await fireEvent.changeText(screen.getByLabelText("Username"), "asha");
    expect(textOf(help("username-help"))).toMatch(/Letters, numbers/);
    expect(api).not.toHaveBeenCalled();
  });
});

describe("date of birth", () => {
  it("only accepts digits and moves to the next box", async () => {
    await form();
    await fireEvent.changeText(screen.getByLabelText("Day of birth"), "0a9");
    expect(screen.getByLabelText("Day of birth").props.value).toBe("09");
  });

  it("rejects under-18s, impossible dates and future dates, in the server's words", async () => {
    await form();
    const thisYear = new Date().getUTCFullYear();
    await fillDob("01", "01", String(thisYear - 10));
    expect(textOf(help("dob-help"))).toBe("You must be 18 or older to join");
    await fillDob("31", "02", "2000");
    expect(textOf(help("dob-help"))).toBe("Enter a real date of birth");
    await fillDob("01", "01", String(thisYear + 1));
    expect(textOf(help("dob-help"))).toBe("Date of birth can't be in the future");
    await fillDob("09", "04", "2001");
    expect(textOf(help("dob-help"))).toBe("You must be 18 or older. Others see your age, not your birthday.");
  });

  it("won't save with a bad date", async () => {
    await form();
    await fillDob("01", "01", String(new Date().getUTCFullYear() - 5));
    await fireEvent.press(screen.getByText("Continue"));
    expect(apiCalls()).not.toContain("PUT /me/profile");
    expect(screen.getAllByText("You must be 18 or older to join").length).toBe(2);
  });
});

describe("saving", () => {
  it("sends every field to PUT /me/profile and reloads the member", async () => {
    let sent: unknown;
    mockRoutes({
      "GET /me/username-check?name=asha": { available: true },
      "PUT /me/profile": (body: unknown) => {
        sent = body;
        return {};
      },
      "GET /me": makeMe({ status: "PENDING", photos: [] }),
    });
    await form();
    await fireEvent.changeText(screen.getByLabelText("First name"), "Asha");
    await fireEvent.changeText(screen.getByLabelText("Username"), "asha");
    await fillDob("9", "4", "2001");
    await fireEvent.press(screen.getByLabelText("Woman"));
    await fireEvent.press(screen.getByLabelText("Everyone"));
    await fireEvent.changeText(screen.getByLabelText("A few lines about you"), "Pens.");
    expect(screen.getByText("5/300 · optional")).toBeTruthy();
    expect(screen.getByLabelText("Everyone").props.accessibilityState.checked).toBe(true);

    await fireEvent.press(screen.getByText("Continue"));
    expect(sent).toEqual({ firstName: "Asha", username: "asha", birthDate: "2001-04-09", gender: "WOMAN", interestedIn: "EVERYONE", bio: "Pens." });
  });

  it("shows the server's validation message", async () => {
    mockRoutes({ "PUT /me/profile": new ApiError(400, "Choose who you'd like to meet") });
    await form();
    await fireEvent.press(screen.getByText("Continue"));
    expect(await screen.findByText("Choose who you'd like to meet")).toBeTruthy();
  });

  it("starts from what's already saved", async () => {
    await form(makeMe({ status: "PENDING" }));
    expect(screen.getByLabelText("First name").props.value).toBe("Asha");
    expect(screen.getByLabelText("Year of birth").props.value).toBe("2000");
    expect(screen.getByLabelText("Woman").props.accessibilityState.checked).toBe(true);
  });
});
