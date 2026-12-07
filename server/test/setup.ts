import { afterAll, beforeEach } from "vitest";
import { prisma } from "../src/db.js";
import { redis } from "../src/redis.js";
import { clearSessionCache } from "../src/live/sessions.js";

/** Every test starts from an empty database and an empty Redis. */
beforeEach(async () => {
  await prisma.$executeRawUnsafe(
    'TRUNCATE "Message","Match","Round","Report","Block","Photo","Session","Theme","User" RESTART IDENTITY CASCADE',
  );
  await redis.flushdb();
  clearSessionCache();
});

afterAll(async () => {
  await prisma.$disconnect();
});
