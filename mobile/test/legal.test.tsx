/* Privacy and Terms carry exactly the website's text (client/src/pages/Legal.tsx). */
import { readFileSync } from "fs";
import { join } from "path";
import { fireEvent, screen } from "@testing-library/react-native";
import { router } from "expo-router";
import PrivacyRoute from "@/app/privacy";
import { BRAND, CONTACT, privacy, terms, UPDATED, type LegalPage } from "@/content/legal";
import { renderApp } from "./helpers";

jest.mock("@/api/client");
jest.mock("@/live/socket");

const source = readFileSync(join(__dirname, "../../client/src/pages/Legal.tsx"), "utf8");

const decode = (s: string) =>
  s
    .replace(/\{BRAND\}/g, BRAND)
    .replace(/\{CONTACT\}/g, CONTACT)
    .replace(/\{" "\}/g, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&apos;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();

/** The paragraphs, headings and list items of one page of the website, in order. */
function websiteBlocks(fn: "Privacy" | "Terms"): string[] {
  const start = source.indexOf(`export function ${fn}(`);
  const end = source.indexOf("export function", start + 10);
  const body = source.slice(start, end === -1 ? undefined : end);
  return [...body.matchAll(/<(p|h2|li)>([\s\S]*?)<\/\1>/g)].map((m) => decode(m[2]!));
}

const appBlocks = (page: LegalPage) => page.blocks.flatMap((b) => ("p" in b ? [b.p] : "h" in b ? [b.h] : b.ul)).map((s) => s.replace(/\s+/g, " ").trim());

it.each([
  ["Privacy", privacy],
  ["Terms", terms],
] as const)("%s matches the website word for word", (name, page) => {
  const site = websiteBlocks(name);
  expect(site.length).toBeGreaterThan(5);
  expect(appBlocks(page)).toEqual(site);
});

it("uses the website's contact address and date", () => {
  expect(source).toContain(`const CONTACT = "${CONTACT}"`);
  expect(source).toContain(`const UPDATED = "${UPDATED}"`);
});

it("renders the page with a link to the other one", async () => {
  await renderApp(<PrivacyRoute />);
  expect(screen.getByText(`Last updated ${UPDATED}`)).toBeTruthy();
  expect(screen.getByText("Your exact location: nobody. Not other members, not admins.")).toBeTruthy();
  await fireEvent.press(screen.getByText("Terms"));
  expect(router.replace).toHaveBeenCalledWith("/terms");
});
