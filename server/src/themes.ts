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
  name: "Evening",
  tokens: {
    bg: "#0e0814",
    surface: "#1c1226",
    text: "#fbf1f6",
    muted: "#b3a0bf",
    accent: "#ff3d8b",
    accentText: "#ffffff",
    like: "#ff2e74",
    pass: "#6f6582",
    radius: "18px",
    fontDisplay: "Instrument Serif",
    fontBody: "Geist",
  },
  art: {},
  copy: { tagline: "Write first. Look second." },
};

/** Weekly looks. Same layout every week; only colour, type and mood change. Love (like) stays rose in every look. */
export const starterThemes: ThemeInput[] = [
  { name: defaultTheme.name, tokens: defaultTheme.tokens, art: {}, copy: defaultTheme.copy },
  {
    name: "Midnight Lilac",
    tokens: {
      bg: "#0d0b1f", surface: "#19163a", text: "#f1eeff", muted: "#9e98c7",
      accent: "#a78bfa", accentText: "#ffffff", like: "#ff4d7d", pass: "#5f5a85",
      radius: "18px", fontDisplay: "Fraunces", fontBody: "Manrope",
    },
    art: {},
    copy: { tagline: "Ten strangers, one late table." },
  },
  {
    name: "Ocean Night",
    tokens: {
      bg: "#06171c", surface: "#0e2830", text: "#eafbfb", muted: "#8fb5b8",
      accent: "#2dd4bf", accentText: "#04211d", like: "#ff5c8a", pass: "#4d6e72",
      radius: "18px", fontDisplay: "Young Serif", fontBody: "Nunito Sans",
    },
    art: {},
    copy: { tagline: "Cool heads, warm hellos." },
  },
  {
    name: "Sunset Spritz",
    tokens: {
      bg: "#fff1ea", surface: "#ffffff", text: "#2a1420", muted: "#8a6474",
      accent: "#ff5a5f", accentText: "#ffffff", like: "#ff3d77", pass: "#c9aab4",
      radius: "18px", fontDisplay: "DM Serif Display", fontBody: "DM Sans",
    },
    art: {},
    copy: { tagline: "Golden hour, good company." },
  },
];
