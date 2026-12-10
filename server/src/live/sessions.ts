import type { Session } from "@prisma/client";
import { prisma } from "../db.js";
import { INTRO_MS, SWIPE_MS } from "./config.js";

let cache: { at: number; value: Session | null } | null = null;
/** Goes up on every clear, so a lookup that started before the clear can't refill the cache. */
let generation = 0;

/**
 * The session people should see: the live one, else the next one.
 * A session stays "current" a little past its end so rounds already running can finish.
 */
export async function currentSession(): Promise<Session | null> {
  if (cache && Date.now() - cache.at < 3_000) return cache.value;
  const started = generation;
  const value = await prisma.session.findFirst({
    where: { endsAt: { gt: new Date(Date.now() - INTRO_MS - SWIPE_MS) } },
    orderBy: { startsAt: "asc" },
  });
  // If the sessions changed while we were looking (an admin saved one), this answer may be stale: don't keep it.
  if (started === generation) cache = { at: Date.now(), value };
  return value;
}

export function clearSessionCache() {
  cache = null;
  generation++;
}

export const isLive = (s: Session) => Date.now() >= s.startsAt.getTime() && Date.now() < s.endsAt.getTime();
