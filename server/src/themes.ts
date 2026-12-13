import { z } from "zod";

const color = z.string().regex(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, "Use a hex color like #ff5c8a");

/** Every theme must provide all of these. The client maps them to CSS variables. */
export const themeTokensSchema = z.object({
  bg: color,
  surface: color,
  text: color,
  muted: color,
  accent: color,
  accentText: color,
  like: color,
  pass: color,
  radius: z.string().regex(/^\d+(px|rem)$/, "Use px or rem, like 16px"),
  fontDisplay: z.string().min(1).max(60),
  fontBody: z.string().min(1).max(60),
});

export const themeInputSchema = z.object({
  name: z.string().min(1).max(80),
  tokens: themeTokensSchema,
  art: z
    .object({
      hero: z.string().url().optional(),
      pattern: z.string().url().optional(),
    })
    .default({}),
  copy: z
    .object({
      tagline: z.string().max(140).optional(),
    })
    .default({}),
});

export type ThemeInput = z.infer<typeof themeInputSchema>;

/** Used when no session is scheduled, so the site always has a look. */
export const defaultTheme: ThemeInput & { id: string } = {
  id: "default",
  name: "Letters",
  tokens: {
    bg: "#ebe4d6",
    surface: "#fbf8f1",
    text: "#22303c",
    muted: "#66707a",
    accent: "#2f5d7c",
    accentText: "#fbf8f1",
    like: "#e0365e",
    pass: "#8d8a83",
    radius: "6px",
    fontDisplay: "Newsreader",
    fontBody: "Instrument Sans",
  },
  art: {},
  copy: { tagline: "Write a letter. Then decide." },
};

/** Light weekly looks. Same layout every week; only colour, type and mood change. Love (like) stays wax pink in every look. */
export const starterThemes: ThemeInput[] = [
  { ...defaultTheme, art: {} },
  {
    name: "Sage Sunday",
    tokens: {
      bg: "#e6e9df", surface: "#f9faf5", text: "#1e2a22", muted: "#6c7c70",
      accent: "#4f8a64", accentText: "#ffffff", like: "#e0365e", pass: "#9aa69d",
      radius: "6px", fontDisplay: "DM Serif Display", fontBody: "DM Sans",
    },
    art: {},
    copy: { tagline: "Slow down. Say hello properly." },
  },
  {
    name: "Golden Hour",
    tokens: {
      bg: "#efe3d0", surface: "#fdf8ef", text: "#2e2118", muted: "#8b7461",
      accent: "#e9803b", accentText: "#ffffff", like: "#e0365e", pass: "#b4a494",
      radius: "6px", fontDisplay: "Young Serif", fontBody: "Nunito Sans",
    },
    art: {},
    copy: { tagline: "Warm intros for the best hour of the week." },
  },
  {
    name: "Lavender Letters",
    tokens: {
      bg: "#e6e2ea", surface: "#faf8fb", text: "#251e33", muted: "#7b7290",
      accent: "#7a5bd6", accentText: "#ffffff", like: "#e0365e", pass: "#a59fb5",
      radius: "6px", fontDisplay: "Gloock", fontBody: "Manrope",
    },
    art: {},
    copy: { tagline: "Write a few kind lines. See who writes back." },
  },
];
