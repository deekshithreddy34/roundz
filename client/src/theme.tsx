import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { api, type NextSession, type Theme } from "./api";

const loadedFonts = new Set<string>();

function loadGoogleFont(family: string) {
  if (loadedFonts.has(family)) return;
  loadedFonts.add(family);
  const name = encodeURIComponent(family).replace(/%20/g, "+");
  // Separate requests because not every font has every weight or an italic. Google rejects a
  // request that names a missing style, so a failed one just leaves the browser on the plain style.
  for (const axes of ["", ":wght@500;600;700", ":ital,wght@1,400;1,500"]) {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = `https://fonts.googleapis.com/css2?family=${name}${axes}&display=swap`;
    document.head.appendChild(link);
  }
}

/** True when a hex colour is dark enough to need light text and dark form controls. */
export function isDark(hex: string) {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255);
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b! < 0.5;
}

/** Writes a theme's tokens to CSS variables. Every component reads only these. */
export function applyTheme(theme: Theme) {
  const t = theme.tokens;
  const root = document.documentElement.style;
  root.setProperty("--bg", t.bg);
  root.setProperty("--surface", t.surface);
  root.setProperty("--text", t.text);
  root.setProperty("--muted", t.muted);
  root.setProperty("--accent", t.accent);
  root.setProperty("--accent-text", t.accentText);
  root.setProperty("--like", t.like);
  root.setProperty("--pass", t.pass);
  root.setProperty("--radius", t.radius);
  root.setProperty("color-scheme", isDark(t.bg) ? "dark" : "light");
  root.setProperty("--font-display", `"${t.fontDisplay}", Georgia, serif`);
  root.setProperty("--font-body", `"${t.fontBody}", system-ui, sans-serif`);
  root.setProperty("--art-hero", theme.art?.hero ? `url("${theme.art.hero}")` : "none");
  root.setProperty("--art-pattern", theme.art?.pattern ? `url("${theme.art.pattern}")` : "none");
  loadGoogleFont(t.fontDisplay);
  loadGoogleFont(t.fontBody);
}

/**
 * Preview deployments (Vercel builds of a branch) talk to the live server, which runs main and so
 * sends main's weekly theme. On a design branch that would paint the new layout in the old colours.
 * Previews therefore ignore the server's theme and keep the look built into the app (index.css).
 * Trying on a look by hand still works.
 */
export function isPreviewHost(hostname: string, vercelEnv?: string) {
  if (vercelEnv) return vercelEnv === "preview";
  return hostname.endsWith(".vercel.app") && hostname.includes("-git-");
}
const useBuiltInLook = typeof window !== "undefined" && isPreviewHost(window.location.hostname, import.meta.env.VITE_VERCEL_ENV);

type Ctx = {
  next: NextSession | null;
  /** The theme on screen: the preview if there is one, else the next session's. */
  theme: Theme | null;
  setPreview: (theme: Theme | null) => void;
};
const ThemeContext = createContext<Ctx>({ next: null, theme: null, setPreview: () => {} });

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [next, setNext] = useState<NextSession | null>(null);
  const [preview, setPreview] = useState<Theme | null>(null);

  useEffect(() => {
    api<NextSession>("/sessions/next").then(setNext).catch(() => {});
  }, []);

  const theme = preview ?? (useBuiltInLook ? null : next?.theme) ?? null;

  useEffect(() => {
    if (theme) applyTheme(theme);
  }, [theme]);

  return <ThemeContext.Provider value={{ next, theme, setPreview }}>{children}</ThemeContext.Provider>;
}

export const useSessionTheme = () => useContext(ThemeContext);
