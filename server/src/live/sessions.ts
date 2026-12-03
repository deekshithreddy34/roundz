import type { Session } from "@prisma/client";
import { prisma } from "../db.js";
import { INTRO_MS, SWIPE_MS } from "./config.js";

let cache: { at: number; value: Session | null } | null = null;

/**
 * The session people should see: the live one, else the next one.
 * A session stays "current" a little past its end so rounds already running can finish.
 */
export async function currentSession(): Promise<Session | null> {
  if (cache && Date.now() - cache.at < 3_000) return cache.value;
  const value = await prisma.session.findFirst({
    where: { endsAt: { gt: new Date(Date.now() - INTRO_MS - SWIPE_MS) } },
    orderBy: { startsAt: "asc" },
  });
  cache = { at: Date.now(), value };
  return value;
}

export function clearSessionCache() {
  cache = null;
}

export const isLive = (s: Session) => Date.now() >= s.startsAt.getTime() && Date.now() < s.endsAt.getTime();
