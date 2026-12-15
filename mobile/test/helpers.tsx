import type { ReactElement } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { ApiError, type LiveRound, type Me, type NextSession, type RoomState } from "@/api";
import { api } from "@/api/client";
import { AuthProvider, meKey } from "@/auth/AuthProvider";
import { nextSessionKey, ThemeProvider } from "@/theme/ThemeProvider";
import { lettersTheme } from "@/theme/tokens";

/*
 * Every test file that uses these does:
 *   jest.mock("@/api/client");       → api() and uploadPhoto() become jest.fn()
 *   jest.mock("@/live/socket");      → send(), getSocket() become fakes
 */

type Handler = unknown | Error | ((body: unknown) => unknown);

/** Answer api(path, { method, body }) by "METHOD /path". An Error rejects; a function gets the body. */
export function mockRoutes(routes: Record<string, Handler>) {
  (api as jest.Mock).mockImplementation(async (path: string, init: { method?: string; body?: unknown } = {}) => {
    const key = `${init.method ?? "GET"} ${path}`;
    if (!(key in routes)) throw new ApiError(404, `No mock for ${key}`);
    const h = routes[key];
    if (h instanceof Error) throw h;
    return typeof h === "function" ? (h as (b: unknown) => unknown)(init.body) : h;
  });
}

export const apiCalls = () => (api as jest.Mock).mock.calls.map(([path, init]) => `${init?.method ?? "GET"} ${path}`);

export function makeClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity, staleTime: Infinity } } });
}

/** Renders inside the app's providers, with the signed-in member and /sessions/next already known. */
export async function renderApp(ui: ReactElement, { me = null, next = nextSession(), client = makeClient() }: { me?: Me | null; next?: NextSession | null; client?: QueryClient } = {}) {
  client.setQueryData(meKey, me);
  if (next) client.setQueryData(nextSessionKey, next);
  const utils = await render(
    <GestureHandlerRootView>
      <QueryClientProvider client={client}>
        <ThemeProvider>
          <AuthProvider>{ui}</AuthProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>,
  );
  return { ...utils, client };
}

/* ---------- fixtures ---------- */

const photo = (n: number) => ({ id: `p${n}`, url: `/api/photos/p${n}` });

export function makeMe(over: Partial<Me> = {}): Me {
  return {
    photos: [photo(1), photo(2), photo(3)],
    reviewNote: null,
    id: "me",
    email: "asha@example.com",
    avatarUrl: null,
    firstName: "Asha",
    username: "asha",
    birthDate: "2000-05-01",
    age: 26,
    bio: "I collect fountain pens.",
    place: null,
    locationAt: null,
    gender: "WOMAN",
    interestedIn: "MEN",
    profileComplete: true,
    status: "APPROVED",
    isAdmin: false,
    ...over,
  };
}

export const HOUR = 3600_000;

export function nextSession(startsAt = new Date(Date.now() + 2 * HOUR), endsAt = new Date(startsAt.getTime() + 2 * HOUR), over: Partial<NextSession> = {}): NextSession {
  const s = { id: "s1", startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString(), minAge: null, maxAge: null };
  return { serverNow: Date.now(), session: s, upcoming: [s], theme: lettersTheme, ...over };
}

export function roomState(phase: RoomState["phase"], over: Partial<RoomState> = {}, now = Date.now()): RoomState {
  const live = phase !== "NOT_STARTED";
  const startsAt = live ? new Date(now - 10 * 60_000) : new Date(now + HOUR);
  return {
    phase,
    serverNow: now,
    session: phase === "NO_SESSION" ? null : { id: "s1", startsAt: startsAt.toISOString(), endsAt: new Date(startsAt.getTime() + 2 * HOUR).toISOString() },
    room: phase === "WAITING" || phase === "ROUND" ? { id: "3", memberCount: 6 } : null,
    round: null,
    ...over,
  };
}

export function liveRound(over: Partial<LiveRound> = {}, now = Date.now()): LiveRound {
  return {
    id: "r1",
    stage: "INTRO",
    endsAt: new Date(now + 45_000).toISOString(),
    stageMs: 60_000,
    partner: {
      id: "u2",
      firstName: "Ravi",
      age: 27,
      bio: "Weekend potter.",
      place: { kind: "WORK", name: "Infosys" },
      distance: "Under 5 km away",
      photos: ["/api/photos/a", "/api/photos/b", "/api/photos/c"],
    },
    myIntro: null,
    partnerIntroDone: false,
    partnerIntro: null,
    myVote: null,
    ...over,
  };
}
