/**
 * The room engine. Decides who joins which room, who gets paired, and how rounds end.
 *
 * - Live state (rooms, who is free, active rounds) is in Redis, so several servers can share it.
 * - Every change to rooms and pairing runs under one Redis lock per session.
 * - Rounds are written to Postgres with conditional updates, so a round can only end once
 *   even if a vote and a deadline arrive at the same moment.
 * - The engine never talks to sockets. It records who needs a fresh state (Notify) and
 *   the caller sends it after the lock is released.
 */
import { randomUUID } from "node:crypto";
import { Prisma, type Gender, type InterestedIn, type Round, type RoundOutcome, type RoundStage, type Session } from "@prisma/client";
import { prisma } from "../db.js";
import { redis } from "../redis.js";
import { k } from "./keys.js";
import { INTRO_MS, ROOM_SIZE, SWIPE_MS } from "./config.js";
import { photoUrl } from "../photos/service.js";

export type Profile = {
  id: string;
  firstName: string;
  gender: Gender;
  interestedIn: InterestedIn;
  avatarUrl: string | null;
};

export type Notify = {
  /** Users whose state changed and need a fresh snapshot. */
  users: Set<string>;
  /** One-off events, like the result of a round. */
  events: { userId: string; name: string; payload: unknown }[];
};

export const newNotify = (): Notify => ({ users: new Set(), events: [] });

/* ---------------- helpers ---------------- */

function likes(i: InterestedIn, g: Gender) {
  return i === "EVERYONE" || (i === "MEN" && g === "MAN") || (i === "WOMEN" && g === "WOMAN");
}

/** Both people must want to meet the other's gender. */
export function compatible(a: Profile, b: Profile) {
  return a.id !== b.id && likes(a.interestedIn, b.gender) && likes(b.interestedIn, a.gender);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const RELEASE = `if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) else return 0 end`;

async function withLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const token = randomUUID();
  const start = Date.now();
  while (!(await redis.set(key, token, "PX", 10_000, "NX"))) {
    if (Date.now() - start > 5_000) throw new Error("Room is busy, try again");
    await sleep(10);
  }
  try {
    return await fn();
  } finally {
    await redis.eval(RELEASE, 1, key, token);
  }
}

async function getProfiles(sid: string, ids: string[]): Promise<Profile[]> {
  if (ids.length === 0) return [];
  const raw = await redis.hmget(k.profiles(sid), ...ids);
  return raw.filter((r): r is string => r !== null).map((r) => JSON.parse(r));
}

async function notifyRoom(sid: string, roomId: string, n: Notify) {
  for (const id of await redis.smembers(k.members(sid, roomId))) n.users.add(id);
}

/** Live keys disappear a few hours after the session ends. */
async function expireLater(session: Session, keys: string[]) {
  const at = Math.floor(session.endsAt.getTime() / 1000) + 6 * 3600;
  const m = redis.multi();
  for (const key of keys) m.expireat(key, at);
  await m.exec();
}

/** No round starts unless it can finish before the session ends. */
const canStartRound = (session: Session) => Date.now() + INTRO_MS + SWIPE_MS <= session.endsAt.getTime();

/* ---------------- joining and leaving ---------------- */

export async function joinRoom(session: Session, user: Profile, n: Notify): Promise<string> {
  const sid = session.id;
  return withLock(k.lock(sid), async () => {
    n.users.add(user.id);
    const existing = await redis.hget(k.userRoom(sid), user.id);
    if (existing) return existing;

    // People you've matched with before already have a chat, so never pair you again.
    const matches = await prisma.match.findMany({
      where: { OR: [{ userAId: user.id }, { userBId: user.id }] },
      select: { userAId: true, userBId: true },
    });
    const prior = matches.map((m) => (m.userAId === user.id ? m.userBId : m.userAId));
    const setup = redis.multi().hset(k.profiles(sid), user.id, JSON.stringify(user));
    if (prior.length) setup.sadd(k.met(sid, user.id), ...prior);
    await setup.exec();
    const met = new Set(await redis.smembers(k.met(sid, user.id)));

    // Prefer a room with someone free who fits; otherwise the first room with space; otherwise a new room.
    let chosen: string | null = null;
    let firstWithSpace: string | null = null;
    for (const roomId of await redis.zrange(k.rooms(sid), 0, -1)) {
      if ((await redis.scard(k.members(sid, roomId))) >= ROOM_SIZE) continue;
      firstWithSpace ??= roomId;
      const free = await getProfiles(sid, await redis.zrange(k.free(sid, roomId), 0, -1));
      if (free.some((p) => compatible(user, p) && !met.has(p.id))) {
        chosen = roomId;
        break;
      }
    }
    chosen ??= firstWithSpace;
    if (!chosen) {
      const seq = await redis.incr(k.roomSeq(sid));
      chosen = String(seq);
      await redis.zadd(k.rooms(sid), seq, chosen);
    }

    await redis
      .multi()
      .sadd(k.members(sid, chosen), user.id)
      .zadd(k.free(sid, chosen), Date.now(), user.id)
      .hset(k.userRoom(sid), user.id, chosen)
      .exec();
    await expireLater(session, [
      k.rooms(sid), k.roomSeq(sid), k.members(sid, chosen), k.free(sid, chosen),
      k.userRoom(sid), k.userRound(sid), k.profiles(sid), k.met(sid, user.id), k.offline(sid),
    ]);

    await notifyRoom(sid, chosen, n);
    await tryPair(session, chosen, n);
    return chosen;
  });
}

export async function leaveRoom(session: Session, userId: string, n: Notify) {
  const sid = session.id;
  await withLock(k.lock(sid), async () => {
    const roomId = await redis.hget(k.userRoom(sid), userId);
    if (!roomId) return;
    const roundId = await redis.hget(k.userRound(sid), userId);

    await redis
      .multi()
      .srem(k.members(sid, roomId), userId)
      .zrem(k.free(sid, roomId), userId)
      .hdel(k.userRoom(sid), userId)
      .hdel(k.userRound(sid), userId)
      .exec();
    n.users.add(userId);

    if (roundId) {
      const round = await prisma.round.findUnique({ where: { id: roundId } });
      if (round) await finishRound(session, round, "EXPIRED", ["INTRO", "SWIPE"], n, userId);
    }
    await notifyRoom(sid, roomId, n);
    await tryPair(session, roomId, n);
  });
}

/* ---------------- pairing ---------------- */

/** Pairs free people in a room, longest-waiting first. Call only while holding the session lock. */
async function tryPair(session: Session, roomId: string, n: Notify) {
  if (!canStartRound(session)) return;
  const sid = session.id;
  const free = await getProfiles(sid, await redis.zrange(k.free(sid, roomId), 0, -1));
  const taken = new Set<string>();

  for (const a of free) {
    if (taken.has(a.id)) continue;
    const met = new Set(await redis.smembers(k.met(sid, a.id)));
    const b = free.find((p) => !taken.has(p.id) && !met.has(p.id) && compatible(a, p));
    if (!b) continue;
    taken.add(a.id);
    taken.add(b.id);
    await startRound(session, roomId, a, b, n);
  }
}

async function startRound(session: Session, roomId: string, a: Profile, b: Profile, n: Notify) {
  const sid = session.id;
  const round = await prisma.round.create({
    data: { sessionId: sid, roomId, userAId: a.id, userBId: b.id, introEndsAt: new Date(Date.now() + INTRO_MS) },
  });
  await redis
    .multi()
    .zrem(k.free(sid, roomId), a.id, b.id)
    .hset(k.userRound(sid), a.id, round.id, b.id, round.id)
    // Mark as met now, so they're never paired twice even if the round times out.
    .sadd(k.met(sid, a.id), b.id)
    .sadd(k.met(sid, b.id), a.id)
    .zadd(k.deadlines, round.introEndsAt.getTime(), `${round.id}:INTRO`)
    .exec();
  await expireLater(session, [k.met(sid, a.id), k.met(sid, b.id)]);
  n.users.add(a.id);
  n.users.add(b.id);
}

/* ---------------- ending rounds ---------------- */

/**
 * Ends a round once. `from` is the stage(s) it must still be in, so a late deadline
 * can't end a round that has already moved on. Call only while holding the session lock.
 */
async function finishRound(
  session: Session,
  round: Round,
  outcome: RoundOutcome,
  from: RoundStage[],
  n: Notify,
  leftBy?: string,
) {
  const res = await prisma.round.updateMany({
    where: { id: round.id, stage: { in: from } },
    data: { stage: "DONE", outcome, endedAt: new Date() },
  });
  if (res.count === 0) return;

  let matchId: string | undefined;
  if (outcome === "MATCH") {
    const [userAId, userBId] = [round.userAId, round.userBId].sort();
    try {
      matchId = (await prisma.match.create({ data: { userAId, userBId, roundId: round.id } })).id;
    } catch (err) {
      if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002")) throw err;
      matchId = (await prisma.match.findUnique({ where: { userAId_userBId: { userAId, userBId } } }))?.id;
    }
  }

  const sid = round.sessionId;
  const ids = [round.userAId, round.userBId];
  const profiles = await getProfiles(sid, ids);
  for (const uid of ids) {
    if ((await redis.hget(k.userRound(sid), uid)) === round.id) await redis.hdel(k.userRound(sid), uid);
    // Back to waiting in the same room, unless they left.
    if (await redis.sismember(k.members(sid, round.roomId), uid)) {
      await redis.zadd(k.free(sid, round.roomId), Date.now(), uid);
    }
    const partner = profiles.find((p) => p.id !== uid);
    n.users.add(uid);
    n.events.push({
      userId: uid,
      name: "round:ended",
      payload: {
        roundId: round.id,
        outcome,
        matchId,
        partnerName: partner?.firstName ?? "Your partner",
        partnerLeft: Boolean(leftBy && leftBy !== uid),
      },
    });
  }

  await tryPair(session, round.roomId, n);
}

async function loadRoundFor(session: Session, userId: string) {
  const roundId = await redis.hget(k.userRound(session.id), userId);
  if (!roundId) return null;
  const round = await prisma.round.findUnique({ where: { id: roundId } });
  if (!round) return null;
  const side = round.userAId === userId ? "A" : round.userBId === userId ? "B" : null;
  return side ? { round, side } : null;
}

export async function submitIntro(session: Session, userId: string, text: string, n: Notify) {
  const found = await loadRoundFor(session, userId);
  if (!found || found.round.stage !== "INTRO") return;
  const { round, side } = found;

  const data = side === "A" ? { introA: text } : { introB: text };
  const where = side === "A" ? { introA: null } : { introB: null };
  await prisma.round.updateMany({ where: { id: round.id, stage: "INTRO", ...where }, data });

  const fresh = await prisma.round.findUnique({ where: { id: round.id } });
  if (fresh?.introA && fresh.introB) {
    const swipeEndsAt = new Date(Date.now() + SWIPE_MS);
    const moved = await prisma.round.updateMany({
      where: { id: round.id, stage: "INTRO" },
      data: { stage: "SWIPE", swipeEndsAt },
    });
    if (moved.count) {
      await redis.multi().zrem(k.deadlines, `${round.id}:INTRO`).zadd(k.deadlines, swipeEndsAt.getTime(), `${round.id}:SWIPE`).exec();
    }
  }
  n.users.add(round.userAId);
  n.users.add(round.userBId);
}

export async function vote(session: Session, userId: string, choice: "LIKE" | "PASS", n: Notify) {
  const found = await loadRoundFor(session, userId);
  if (!found || found.round.stage !== "SWIPE") return;
  const { round, side } = found;

  const data = side === "A" ? { voteA: choice } : { voteB: choice };
  const where = side === "A" ? { voteA: null } : { voteB: null };
  await prisma.round.updateMany({ where: { id: round.id, stage: "SWIPE", ...where }, data });
  n.users.add(userId); // Only the voter learns their vote was saved; the partner learns nothing.

  const fresh = await prisma.round.findUnique({ where: { id: round.id } });
  if (fresh?.voteA && fresh.voteB) {
    const outcome = fresh.voteA === "LIKE" && fresh.voteB === "LIKE" ? "MATCH" : "NO_MATCH";
    await withLock(k.lock(session.id), async () => {
      await redis.zrem(k.deadlines, `${round.id}:SWIPE`);
      await finishRound(session, fresh, outcome, ["SWIPE"], n);
    });
  }
}

/** Called when a stage's deadline passes. Missing intros or votes mean the round expires. */
export async function expireRound(roundId: string, stage: RoundStage, n: Notify) {
  const round = await prisma.round.findUnique({ where: { id: roundId }, include: { session: true } });
  if (!round || round.stage !== stage) return;
  await withLock(k.lock(round.sessionId), () => finishRound(round.session, round, "EXPIRED", [stage], n));
}

/* ---------------- state ---------------- */

export type RoomState = {
  phase: "NO_SESSION" | "NOT_STARTED" | "OUTSIDE" | "WAITING" | "ROUND" | "ENDED";
  serverNow: number;
  session: { id: string; startsAt: string; endsAt: string } | null;
  room: { id: string; memberCount: number } | null;
  round: {
    id: string;
    stage: "INTRO" | "SWIPE";
    endsAt: string;
    stageMs: number;
    partner: { firstName: string; photos: string[] };
    myIntro: string | null;
    partnerIntroDone: boolean;
    /** Only shown once both intros are in. */
    partnerIntro: string | null;
    myVote: "LIKE" | "PASS" | null;
  } | null;
};

/** Everything one person's screen needs. The client renders only from this, so a refresh restores it. */
export async function computeState(session: Session | null, userId: string): Promise<RoomState> {
  const now = Date.now();
  const base = {
    serverNow: now,
    session: session
      ? { id: session.id, startsAt: session.startsAt.toISOString(), endsAt: session.endsAt.toISOString() }
      : null,
    room: null,
    round: null,
  };
  if (!session) return { ...base, phase: "NO_SESSION" };

  const sid = session.id;
  const [roomId, roundId] = await Promise.all([redis.hget(k.userRoom(sid), userId), redis.hget(k.userRound(sid), userId)]);
  const room = roomId ? { id: roomId, memberCount: await redis.scard(k.members(sid, roomId)) } : null;

  if (roundId) {
    const photos = { orderBy: { position: "asc" as const }, select: { id: true } };
    const round = await prisma.round.findUnique({
      where: { id: roundId },
      include: {
        userA: { select: { firstName: true, photos } },
        userB: { select: { firstName: true, photos } },
      },
    });
    if (round && round.stage !== "DONE") {
      const mine = round.userAId === userId ? "A" : "B";
      const partner = mine === "A" ? round.userB : round.userA;
      const myIntro = mine === "A" ? round.introA : round.introB;
      const theirIntro = mine === "A" ? round.introB : round.introA;
      const swipe = round.stage === "SWIPE";
      return {
        ...base,
        phase: "ROUND",
        room,
        round: {
          id: round.id,
          stage: round.stage,
          endsAt: (swipe ? round.swipeEndsAt! : round.introEndsAt).toISOString(),
          stageMs: swipe ? SWIPE_MS : INTRO_MS,
          partner: { firstName: partner.firstName ?? "Someone", photos: partner.photos.map((p) => photoUrl(p.id)) },
          myIntro,
          partnerIntroDone: Boolean(theirIntro),
          partnerIntro: swipe ? theirIntro : null,
          myVote: (mine === "A" ? round.voteA : round.voteB) ?? null,
        },
      };
    }
  }

  if (now >= session.endsAt.getTime()) return { ...base, room, phase: "ENDED" };
  if (room) return { ...base, room, phase: "WAITING" };
  if (now < session.startsAt.getTime()) return { ...base, phase: "NOT_STARTED" };
  return { ...base, phase: "OUTSIDE" };
}
