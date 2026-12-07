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
  name: "Illustrated",
  tokens: {
    bg: "#f6e2a8",
    surface: "#fffaf0",
    text: "#1f2b4d",
    muted: "#4a5478",
    accent: "#e5483b",
    accentText: "#fffaf0",
    like: "#e5483b",
    pass: "#9aa0b8",
    radius: "22px",
    fontDisplay: "Bricolage Grotesque",
    fontBody: "DM Sans",
  },
  art: {},
  copy: { tagline: "Write first. Look second." },
};

/** Weekly looks. Same layout every week; only colour, type and mood change. Love (like) stays red in every look. */
export const starterThemes: ThemeInput[] = [
  { name: defaultTheme.name, tokens: defaultTheme.tokens, art: {}, copy: defaultTheme.copy },
  {
    name: "Peach Fizz",
    tokens: {
      bg: "#ffd3bd", surface: "#fff8f2", text: "#3a1f2b", muted: "#6e4b58",
      accent: "#3a1f2b", accentText: "#fff8f2", like: "#e5483b", pass: "#b9a0a8",
      radius: "22px", fontDisplay: "Bricolage Grotesque", fontBody: "DM Sans",
    },
    art: {},
    copy: { tagline: "Ten strangers, one sunny table." },
  },
  {
    name: "Mint Day",
    tokens: {
      bg: "#bfe5d6", surface: "#fbfff9", text: "#183b3a", muted: "#45625f",
      accent: "#ef6f3c", accentText: "#fffaf0", like: "#e5483b", pass: "#94aba7",
      radius: "22px", fontDisplay: "Fredoka", fontBody: "Nunito Sans",
    },
    art: {},
    copy: { tagline: "Cool heads, warm hellos." },
  },
  {
    name: "Night Market",
    tokens: {
      bg: "#1f2b4d", surface: "#2b3963", text: "#fff3d6", muted: "#c3c4d8",
      accent: "#f2b33d", accentText: "#1f2b4d", like: "#ff5a4c", pass: "#6b7397",
      radius: "22px", fontDisplay: "Bricolage Grotesque", fontBody: "DM Sans",
    },
    art: {},
    copy: { tagline: "Late lights, good company." },
  },
];
