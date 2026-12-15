/* The week's theme from GET /api/sessions/next; "Letters" until it answers or if it's broken. */
import { screen } from "@testing-library/react-native";
import { Text } from "react-native";
import { api } from "@/api/client";
import { clockOffset, resetClock } from "@/lib/clock";
import { useColors } from "@/theme/ThemeProvider";
import { lettersTheme, paletteOf, radiusOf, withAlpha } from "@/theme/tokens";
import { mockRoutes, nextSession, renderApp } from "./helpers";

jest.mock("@/api/client");
jest.mock("@/live/socket");

beforeEach(() => {
  (api as jest.Mock).mockReset();
  resetClock();
});

function Swatch() {
  const c = useColors();
  return <Text testID="swatch">{`${c.bg} ${c.accent} ${c.radius}`}</Text>;
}

it("the Letters look matches the brief: paper, card, ink, muted, accent, like, pass, 6 px corners", () => {
  const p = paletteOf(lettersTheme.tokens);
  expect(p).toMatchObject({ bg: "#ebe4d6", surface: "#fbf8f1", text: "#22303c", muted: "#66707a", accent: "#2f5d7c", like: "#e0365e", pass: "#8d8a83", radius: 6 });
  expect(lettersTheme.name).toBe("Letters");
});

it("uses Letters until /sessions/next answers", async () => {
  mockRoutes({ "GET /sessions/next": new Promise(() => {}) });
  await renderApp(<Swatch />, { next: null });
  expect(screen.getByTestId("swatch").props.children).toBe("#ebe4d6 #2f5d7c 6");
});

it("switches to the week's theme from the server, and syncs the clock from its serverNow", async () => {
  const winter = { id: "winter", name: "Winter", tokens: { ...lettersTheme.tokens, bg: "#e8edf2", accent: "#1d4e89", radius: "10px" }, art: {}, copy: {} };
  mockRoutes({ "GET /sessions/next": { ...nextSession(), theme: winter, serverNow: Date.now() + 90_000 } });
  await renderApp(<Swatch />, { next: null });
  expect(await screen.findByText("#e8edf2 #1d4e89 10")).toBeTruthy();
  expect(Math.round(clockOffset() / 1000)).toBe(90);
});

it("bad values from a theme fall back to Letters", () => {
  const p = paletteOf({ bg: "red", accent: "#123", radius: "lots" });
  expect(p.bg).toBe("#ebe4d6");
  expect(p.accent).toBe("#123");
  expect(p.radius).toBe(6);
  expect(radiusOf("1rem")).toBe(16);
  expect(withAlpha("#22303c", 0.5)).toBe("rgba(34, 48, 60, 0.5)");
});
