import type { Theme, ThemeTokens } from "@/api";

/** The "Letters" look (server/src/themes.ts → defaultTheme). Used until the server answers, and offline. */
export const lettersTheme: Theme = {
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

/**
 * The bundled type: Newsreader for headings (italic for emphasis), Instrument Sans for body,
 * IBM Plex Mono for small uppercase labels and Caveat for handwriting. Names are the keys given to useFonts.
 */
export const fonts = {
  display: "Newsreader_400Regular",
  displayItalic: "Newsreader_400Regular_Italic",
  displayMedium: "Newsreader_500Medium",
  body: "InstrumentSans_400Regular",
  bodyMedium: "InstrumentSans_500Medium",
  bodySemi: "InstrumentSans_600SemiBold",
  bodyBold: "InstrumentSans_700Bold",
  mono: "IBMPlexMono_400Regular",
  monoMedium: "IBMPlexMono_500Medium",
  hand: "Caveat_500Medium",
} as const;

export type Palette = {
  bg: string;
  surface: string;
  text: string;
  muted: string;
  accent: string;
  accentText: string;
  like: string;
  pass: string;
  /** Hairlines and borders: ink at low strength. */
  line: string;
  /** A light wash of the accent, for selected states. */
  tint: string;
  radius: number;
};

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

/** "#abc" or "#aabbcc" + alpha (0–1) → "rgba(…)". */
export function withAlpha(hex: string, alpha: number): string {
  if (!HEX.test(hex)) return hex;
  let h = hex.slice(1);
  if (h.length === 3) h = h.replace(/./g, (c) => c + c);
  const n = parseInt(h, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

/** "6px" → 6, "1rem" → 16. Falls back to the Letters 6 px corners. */
export function radiusOf(value: string | undefined): number {
  const m = /^(\d+(?:\.\d+)?)(px|rem)$/.exec(value ?? "");
  if (!m) return 6;
  return m[2] === "rem" ? Number(m[1]) * 16 : Number(m[1]);
}

/** A theme's tokens as the colours and corner radius every component reads. Bad values fall back to Letters. */
export function paletteOf(tokens: Partial<ThemeTokens> | undefined): Palette {
  const base = lettersTheme.tokens;
  const pick = (k: keyof Omit<ThemeTokens, "radius" | "fontDisplay" | "fontBody">) => {
    const v = tokens?.[k];
    return typeof v === "string" && HEX.test(v) ? v : base[k];
  };
  const text = pick("text");
  const accent = pick("accent");
  return {
    bg: pick("bg"),
    surface: pick("surface"),
    text,
    muted: pick("muted"),
    accent,
    accentText: pick("accentText"),
    like: pick("like"),
    pass: pick("pass"),
    line: withAlpha(text, 0.14),
    tint: withAlpha(accent, 0.1),
    radius: radiusOf(tokens?.radius),
  };
}
