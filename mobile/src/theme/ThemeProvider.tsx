import { createContext, useContext, useMemo, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, type NextSession, type Theme } from "@/api";
import { syncClock } from "@/lib/clock";
import { lettersTheme, paletteOf, type Palette } from "./tokens";

type Ctx = {
  /** /sessions/next: the next session, the upcoming list and the week's theme. Null until it loads. */
  next: NextSession | null;
  theme: Theme;
  colors: Palette;
};

const ThemeContext = createContext<Ctx>({ next: null, theme: lettersTheme, colors: paletteOf(lettersTheme.tokens) });

export const nextSessionKey = ["sessions", "next"] as const;

/** Loads the next session and corrects the clock from its `serverNow`. */
export async function fetchNextSession(): Promise<NextSession> {
  const sentAt = Date.now();
  const n = await api<NextSession>("/sessions/next");
  if (n.serverNow) syncClock(n.serverNow, sentAt);
  return n;
}

/**
 * The week's look. Every colour comes from the theme of the next (or live) session, like the website;
 * layout never changes between themes. Until the server answers, the built-in "Letters" look is used.
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const { data } = useQuery({ queryKey: nextSessionKey, queryFn: fetchNextSession, staleTime: 60_000, refetchInterval: 5 * 60_000 });
  const value = useMemo<Ctx>(() => {
    const theme = data?.theme?.tokens ? data.theme : lettersTheme;
    return { next: data ?? null, theme, colors: paletteOf(theme.tokens) };
  }, [data]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export const useSessionTheme = () => useContext(ThemeContext);
export const useColors = () => useContext(ThemeContext).colors;
