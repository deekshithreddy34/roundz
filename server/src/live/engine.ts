/**
 * The room engine. Decides who joins which room, who gets paired, and how rounds end.
 *
 * - Live state (rooms, who is free, active rounds) is in Redis, so several servers can share it.
 * - Taking a seat needs no lock: one atomic Redis script claims a seat only if the room has space.
 *   Pairing, leaving and ending rounds run under a lock per room, so rooms never wait on each other.
 * - Waiters on one server queue in order (FIFO) instead of polling, so nobody starves.
 * - Rounds are written to Postgres with conditional updates, so a round can only end once
 *   even if a vote and a deadline arrive at the same moment.
 * - The engine never talks to sockets. It records who needs a fresh state (Notify) and
 *   the caller sends it after the lock is released.
 */
import { ageOn } from "../identity.js";
import { blockedIds } from "../safety.js";
import { closeness, distanceBand } from "../nearby.js";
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
  /** For pairing people close to each other first. Kept server-side only. */
  lat: number | null;
  lng: number | null;
  placeKey: string | null;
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

const LOCK_WAIT_MS = 15_000;

/** A table stayed busy longer than LOCK_WAIT_MS. The message is what members see. */
export class RoomBusyError extends Error {
  constructor() {
    super("Room is busy, try again");
  }
}
/** Per-key queue of waiters on this server: each waits for the one before it. */
const queues = new Map<string, Promise<void>>();

/**
 * Runs fn holding `key`. Within a server, callers take turns in arrival order; across servers,
 * a Redis lock decides. Only the head of a server's queue ever touches Redis.
 */
async function withLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const start = Date.now();
  const prev = queues.get(key) ?? Promise.resolve();
  let release!: () => void;
  const mine = new Promise<void>((r) => (release = r));
  const tail = prev.then(() => mine);
  queues.set(key, tail);
  try {
    let timer: NodeJS.Timeout | undefined;
    const timedOut = await Promise.race([
      prev.then(() => false),
      new Promise<boolean>((r) => (timer = setTimeout(() => r(true), LOCK_WAIT_MS))),
    ]);
    clearTimeout(timer);
    if (timedOut) throw new RoomBusyError();

    const token = randomUUID();
    while (!(await redis.set(key, token, "PX", 10_000, "NX"))) {
      if (Date.now() - start > LOCK_WAIT_MS) throw new RoomBusyError();
      await sleep(15 + Math.random() * 20);
    }
    try {
      return await fn();
    } finally {
      await redis.eval(RELEASE, 1, key, token);
    }
  } finally {
    release();
    if (queues.get(key) === tail) queues.delete(key);
  }
}

async function getProfiles(sid: string, ids: string[]): Promise<Profile[]> {
  if (ids.length === 0) return [];
  const raw = await redis.hmget(k.profiles(sid), ...ids);
  return raw.filter((r): r is string => r !== null).map((r) => JSON.parse(r));
}

/**
 * Someone sat down or left: the others at the table only need the new head count, so they get a
 * small "room:count" event instead of a full state rebuild (which reads the database for anyone in a round).
 */
async function notifyRoomCount(sid: string, roomId: string, n: Notify) {
  const members = await redis.smembers(k.members(sid, roomId));
  for (const id of members) n.events.push({ userId: id, name: "room:count", payload: { roomId, memberCount: members.length } });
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

/** Takes a seat only if the room has space (and you aren't seated already). Returns the room id, or nil. */
const CLAIM_SEAT = `
local seated = redis.call("hget", KEYS[3], ARGV[1])
if seated then return seated end
if redis.call("scard", KEYS[1]) >= tonumber(ARGV[3]) then return false end
redis.call("sadd", KEYS[1], ARGV[1])
redis.call("zadd", KEYS[2], ARGV[2], ARGV[1])
redis.call("hset", KEYS[3], ARGV[1], ARGV[4])
return ARGV[4]`;

/**
 * Takes a seat in one atomic step, so it can't lose a race and never needs a retry: the preferred
 * room if it still has space, else the first room with space, else a new room.
 * KEYS: rooms, roomSeq, userRoom. ARGV: user id, now, room size, members key and free key
 * (with "#" for the room id), preferred room id or "".
 */
const CLAIM_ANY_SEAT = `
local user, now, size = ARGV[1], ARGV[2], tonumber(ARGV[3])
local seated = redis.call("hget", KEYS[3], user)
if seated then return seated end
local function sit(r)
  local members = (string.gsub(ARGV[4], "#", r))
  if redis.call("scard", members) >= size then return false end
  redis.call("sadd", members, user)
  redis.call("zadd", (string.gsub(ARGV[5], "#", r)), now, user)
  redis.call("hset", KEYS[3], user, r)
  return r
end
if ARGV[6] ~= "" and sit(ARGV[6]) then return ARGV[6] end
for _, r in ipairs(redis.call("zrange", KEYS[1], 0, -1)) do
  if sit(r) then return r end
end
local seq = tostring(redis.call("incr", KEYS[2]))
redis.call("zadd", KEYS[1], tonumber(seq), seq)
return sit(seq)`;

/** The room whose free people fit you best, or null to take the first room with space. */
async function pickRoom(sid: string, user: Profile, met: Set<string>): Promise<string | null> {
  const roomIds = await redis.zrange(k.rooms(sid), 0, -1);
  if (roomIds.length) {
    const read = redis.multi();
    for (const r of roomIds) read.scard(k.members(sid, r)).zrange(k.free(sid, r), 0, -1);
    const out = (await read.exec()) ?? [];
    const open = roomIds
      .map((id, i) => ({ id, size: Number(out[i * 2]?.[1] ?? 0), free: (out[i * 2 + 1]?.[1] as string[]) ?? [] }))
      .filter((r) => r.size < ROOM_SIZE);
    const profiles = new Map((await getProfiles(sid, [...new Set(open.flatMap((r) => r.free))])).map((p) => [p.id, p]));
    // The room whose free people are closest to you (same place, then nearby), if anyone fits at all.
    let best: { id: string; score: number } | null = null;
    for (const r of open) {
      for (const id of r.free) {
        const p = profiles.get(id);
        if (!p || met.has(p.id) || !compatible(user, p)) continue;
        const score = closeness(user, p);
        if (!best || score < best.score) best = { id: r.id, score };
      }
      if (best?.score === 0) break;
    }
    if (best) return best.id;
  }
  return null;
}

/**
 * Takes a seat. Normally the best-fitting table is chosen. With `nearId` ("someone in mind"), the seat
 * is only at that member's table: if they aren't seated, their table is full, or either has blocked the
 * other, nobody is seated and this returns null, so the caller can try again shortly. The answer never
 * says which of those it was. At the table it's an ordinary seat: pairing works as for everyone else.
 */
export async function joinRoom(session: Session, user: Profile, n: Notify, nearId?: string): Promise<string | null> {
  const sid = session.id;
  n.users.add(user.id);
  const already = await redis.hget(k.userRoom(sid), user.id);
  if (already) return already;

  let nearRoom: string | null = null;
  if (nearId) {
    nearRoom = await redis.hget(k.userRoom(sid), nearId);
    if (!nearRoom || (await redis.scard(k.members(sid, nearRoom))) >= ROOM_SIZE) return null;
    if ((await blockedIds(user.id)).includes(nearId)) return null;
  }

  // Database and setup work happens before any lock, so it never holds anyone else up.
  // People you've matched with before already have a chat, so never pair you again.
  const matches = await prisma.match.findMany({
    where: { OR: [{ userAId: user.id }, { userBId: user.id }] },
    select: { userAId: true, userBId: true },
  });
  const prior = matches.map((m) => (m.userAId === user.id ? m.userBId : m.userAId));
  // Blocked either way: never paired.
  prior.push(...(await blockedIds(user.id)));
  const setup = redis.multi().hset(k.profiles(sid), user.id, JSON.stringify(user));
  if (prior.length) setup.sadd(k.met(sid, user.id), ...prior);
  await setup.exec();
  const met = new Set(await redis.smembers(k.met(sid, user.id)));

  // No lock for seating: pick a preferred room from a snapshot, then claim a seat atomically in Redis.
  // The claim always succeeds (it falls back to any room with space, or a new one). Nobody waits on anybody else.
  let chosen: string;
  if (nearRoom) {
    // One try: if the last chair went in the meantime, wait like any other full table.
    const got = (await redis.eval(CLAIM_SEAT, 3, k.members(sid, nearRoom), k.free(sid, nearRoom), k.userRoom(sid), user.id, Date.now(), ROOM_SIZE, nearRoom)) as string | null;
    if (!got) return null;
    chosen = got;
  } else {
    const preferred = (await pickRoom(sid, user, met)) ?? "";
    chosen = (await redis.eval(
      CLAIM_ANY_SEAT, 3, k.rooms(sid), k.roomSeq(sid), k.userRoom(sid),
      user.id, Date.now(), ROOM_SIZE, k.members(sid, "#"), k.free(sid, "#"), preferred,
    )) as string;
  }

  await expireLater(session, [
    k.rooms(sid), k.roomSeq(sid), k.members(sid, chosen), k.free(sid, chosen),
    k.userRoom(sid), k.userRound(sid), k.profiles(sid), k.met(sid, user.id), k.offline(sid),
  ]);
  await notifyRoomCount(sid, chosen, n);
  return chosen;
}

/**
 * Pairs whoever is free at one table. Called right after someone sits down, separately from the join,
 * so taking a seat never waits for a busy table. If the table stays busy, the pairing sweep catches up.
 */
export async function pairRoom(session: Session, roomId: string, n: Notify) {
  await withLock(k.roomLock(session.id, roomId), () => tryPair(session, roomId, n)).catch((err) => {
    if (!(err instanceof RoomBusyError)) throw err;
  });
}

/**
 * Safety net, run every few seconds: pairs free people at any table where a pairing was skipped
 * because the table was busy. Cheap when there's nothing to do (one Redis read for all tables).
 */
export async function pairWaiting(session: Session, n: Notify) {
  if (!canStartRound(session)) return;
  const sid = session.id;
  const roomIds = await redis.zrange(k.rooms(sid), 0, -1);
  if (!roomIds.length) return;
  const read = redis.multi();
  for (const r of roomIds) read.zcard(k.free(sid, r));
  const counts = (await read.exec()) ?? [];
  // Tables don't wait on each other, so a busy one can't hold up the rest.
  await Promise.all(roomIds.filter((_, i) => Number(counts[i]?.[1] ?? 0) >= 2).map((r) => pairRoom(session, r, n)));
}

export async function leaveRoom(session: Session, userId: string, n: Notify) {
  const sid = session.id;
  const seatedIn = await redis.hget(k.userRoom(sid), userId);
  if (!seatedIn) return;
  await withLock(k.roomLock(sid, seatedIn), async () => {
    const roomId = await redis.hget(k.userRoom(sid), userId);
    if (roomId !== seatedIn) return;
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
    await notifyRoomCount(sid, roomId, n);
    await tryPair(session, roomId, n);
  });
}

/* ---------------- pairing ---------------- */

/**
 * Pairs free people in a room. Best pairs first: same place, then nearby, then anyone.
 * Waiting counts too: every 45s someone waits, their pairs rank one level better, so nobody waits forever
 * while closer pairs keep forming. Ties go to whoever has waited longest. Call only while holding that room's lock.
 */
async function tryPair(session: Session, roomId: string, n: Notify) {
  if (!canStartRound(session)) return;
  const sid = session.id;
  const entries = await redis.zrange(k.free(sid, roomId), 0, -1, "WITHSCORES");
  if (entries.length < 4) return;
  const since = new Map<string, number>();
  for (let i = 0; i < entries.length; i += 2) since.set(entries[i]!, Number(entries[i + 1]));
  const free = await getProfiles(sid, [...since.keys()]);
  if (free.length < 2) return;

  const mets = await Promise.all(free.map((a) => redis.smembers(k.met(sid, a.id))));
  const now = Date.now();
  const pairs: { a: Profile; b: Profile; rank: number; waited: number }[] = [];
  free.forEach((a, i) => {
    const met = new Set(mets[i]);
    for (const b of free.slice(i + 1)) {
      if (met.has(b.id) || !compatible(a, b)) continue;
      const oldest = Math.min(since.get(a.id) ?? now, since.get(b.id) ?? now);
      const waitedMs = now - oldest;
      pairs.push({ a, b, rank: closeness(a, b) - Math.floor(waitedMs / 45_000), waited: waitedMs });
    }
  });
  pairs.sort((x, y) => x.rank - y.rank || y.waited - x.waited);

  const taken = new Set<string>();
  for (const { a, b } of pairs) {
    if (taken.has(a.id) || taken.has(b.id)) continue;
    taken.add(a.id);
    taken.add(b.id);
    // Longer waiter is "A", so their round record reads naturally.
    const [first, second] = (since.get(a.id) ?? 0) <= (since.get(b.id) ?? 0) ? [a, b] : [b, a];
    await startRound(session, roomId, first, second, n);
  }
}

async function startRound(session: Session, roomId: string, a: Profile, b: Profile, n: Notify) {
  const sid = session.id;
  // The distance label is worked out once, from the saved locations, and never changes during the round.
  const where = await prisma.user.findMany({ where: { id: { in: [a.id, b.id] } }, select: { id: true, lat: true, lng: true, placeKey: true } });
  const [wa, wb] = [where.find((u) => u.id === a.id), where.find((u) => u.id === b.id)];
  const distance = wa && wb ? distanceBand(wa, wb) : null;
  const round = await prisma.round.create({
    data: { sessionId: sid, roomId, userAId: a.id, userBId: b.id, distance, introEndsAt: new Date(Date.now() + INTRO_MS) },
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
 * can't end a round that has already moved on. Call only while holding the round's room lock.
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
    await withLock(k.roomLock(session.id, round.roomId), async () => {
      await redis.zrem(k.deadlines, `${round.id}:SWIPE`);
      await finishRound(session, fresh, outcome, ["SWIPE"], n);
    }).catch(async (err) => {
      if (!(err instanceof RoomBusyError)) throw err;
      // The vote is saved. Instead of an error, hand the round to the deadline sweep, which ends it
      // with the real result (expireRound reads both votes) as soon as the table is free.
      await redis.zadd(k.deadlines, Date.now(), `${round.id}:SWIPE`);
    });
  }
}

/**
 * After a block: the two are never paired again this session, and a round they're in together ends now.
 * The blocked person just sees "no match", never that they were blocked.
 */
export async function applyBlock(session: Session | null, a: string, b: string, n: Notify) {
  if (!session) return;
  const sid = session.id;
  await redis.multi().sadd(k.met(sid, a), b).sadd(k.met(sid, b), a).exec();
  await expireLater(session, [k.met(sid, a), k.met(sid, b)]);
  const roundId = await redis.hget(k.userRound(sid), a);
  if (!roundId) return;
  const round = await prisma.round.findUnique({ where: { id: roundId } });
  if (!round || round.stage === "DONE") return;
  if (![round.userAId, round.userBId].includes(b)) return;
  await withLock(k.roomLock(sid, round.roomId), async () => {
    await redis.zrem(k.deadlines, `${round.id}:INTRO`, `${round.id}:SWIPE`);
    await finishRound(session, round, "NO_MATCH", ["INTRO", "SWIPE"], n);
  });
}

/**
 * Called when a stage's deadline passes. Missing intros or votes mean the round expires.
 * If both votes are in (the second one arrived while the table was busy), it ends with their real result.
 */
export async function expireRound(roundId: string, stage: RoundStage, n: Notify) {
  const round = await prisma.round.findUnique({ where: { id: roundId }, include: { session: true } });
  if (!round || round.stage !== stage) return;
  const outcome: RoundOutcome =
    stage === "SWIPE" && round.voteA && round.voteB ? (round.voteA === "LIKE" && round.voteB === "LIKE" ? "MATCH" : "NO_MATCH") : "EXPIRED";
  await withLock(k.roomLock(round.sessionId, round.roomId), () => finishRound(round.session, round, outcome, [stage], n));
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
    partner: {
      id: string;
      firstName: string;
      /** Whole years, or null for older profiles that haven't added a date of birth yet. */
      age: number | null;
      bio: string | null;
      place: { kind: "COLLEGE" | "WORK" | "HANGOUT"; name: string } | null;
      /** A rough band like "Under 5 km away", or null if either hasn't shared a location. */
      distance: string | null;
      photos: string[];
    };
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
        userA: { select: { firstName: true, birthDate: true, bio: true, placeKind: true, placeName: true, photos } },
        userB: { select: { firstName: true, birthDate: true, bio: true, placeKind: true, placeName: true, photos } },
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
          partner: {
            id: mine === "A" ? round.userBId : round.userAId,
            firstName: partner.firstName ?? "Someone",
            age: partner.birthDate ? ageOn(partner.birthDate) : null,
            bio: partner.bio,
            place: partner.placeKind && partner.placeName ? { kind: partner.placeKind, name: partner.placeName } : null,
            distance: round.distance,
            photos: partner.photos.map((p) => photoUrl(p.id)),
          },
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
