import type { Request, RequestHandler } from "express";
import type { ClientRateLimitInfo, Options, Store } from "express-rate-limit";
import { redis } from "./redis.js";

/**
 * Per-member limits: [uses, window in seconds]. Kept in Redis, so they hold across restarts and servers.
 * Generous on purpose: a real member never meets them during a normal evening. They stop scripts.
 */
export const LIMITS = {
  chat: [30, 60], // chat messages a minute
  intro: [10, 60], // letters a minute (one per round)
  vote: [20, 60],
  join: [20, 60], // taking a seat, including "someone in mind" username lookups
  leave: [20, 60],
  usernameCheck: [60, 60],
  profile: [30, 600], // profile, bio and place saves per 10 minutes
  places: [120, 60], // place-name suggestions while typing
  tokens: [60, 60], // socket and photo tokens a minute
  photoUpload: [40, 3600],
  photoEdit: [60, 3600], // remove, reorder, resubmit
  block: [30, 3600],
  report: [10, 3600],
  deleteAccount: [5, 3600],
} as const satisfies Record<string, readonly [number, number]>;

export type LimitName = keyof typeof LIMITS;

/** INCR, and start the window on the first use. One round trip, atomic. */
const COUNT = `local c = redis.call('INCR', KEYS[1]) if c == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end return {c, redis.call('PTTL', KEYS[1])}`;

async function count(key: string, windowMs: number): Promise<{ hits: number; ttlMs: number }> {
  const [hits, ttlMs] = (await redis.eval(COUNT, 1, key, windowMs)) as [number, number];
  return { hits, ttlMs: ttlMs > 0 ? ttlMs : windowMs };
}

/**
 * Counts one use and says whether it's within the limit.
 * If Redis can't answer, it allows the use rather than lock every member out.
 */
export async function allow(name: LimitName, who: string): Promise<boolean> {
  const [max, windowS] = LIMITS[name];
  try {
    return (await count(`limit:${name}:${who}`, windowS * 1000)).hits <= max;
  } catch (err) {
    console.error("[limits]", (err as Error).message);
    return true;
  }
}

export const TOO_MANY = "You're doing that a lot. Wait a minute and try again.";

/** For routes after requireUser: limits each member separately. */
export function limitPerMember(name: LimitName): RequestHandler {
  return async (_req, res, next) => {
    if (await allow(name, res.locals.user.id)) return next();
    res.status(429).json({ error: TOO_MANY });
  };
}

/**
 * Who is asking, for limits on people who aren't signed in yet.
 * Website requests arrive through Vercel and then Render, so req.ip (the hop Render saw) is a Vercel
 * address shared by many people. The address before it in X-Forwarded-For is added, so they don't share
 * one counter. A caller going straight to Render can fake that part, so every limit keyed on this has a
 * second, higher limit keyed on req.ip alone, which can't be faked.
 */
export function visitorKey(req: Request): string {
  const hops = String(req.headers["x-forwarded-for"] ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  return `${req.ip}|${hops.length >= 2 ? hops[hops.length - 2] : ""}`;
}

/** Keeps express-rate-limit's counts in Redis instead of memory. */
export class RedisLimitStore implements Store {
  localKeys = false;
  private windowMs = 60_000;
  constructor(public prefix: string) {}

  init(options: Options) {
    this.windowMs = options.windowMs;
  }

  async increment(key: string): Promise<ClientRateLimitInfo> {
    const { hits, ttlMs } = await count(this.prefix + key, this.windowMs);
    return { totalHits: hits, resetTime: new Date(Date.now() + ttlMs) };
  }

  async decrement(key: string) {
    await redis.decr(this.prefix + key);
  }

  async resetKey(key: string) {
    await redis.del(this.prefix + key);
  }
}
