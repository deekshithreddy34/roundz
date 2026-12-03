import { Redis } from "ioredis";

const url = process.env.REDIS_URL ?? "redis://localhost:6379";

/** Logs connection problems instead of crashing; ioredis keeps reconnecting on its own. */
function make() {
  const r = new Redis(url);
  let last = 0;
  r.on("error", (err) => {
    if (Date.now() - last > 10_000) console.error("[redis]", err.message);
    last = Date.now();
  });
  return r;
}

export const redis = make();
export const createRedis = make;
