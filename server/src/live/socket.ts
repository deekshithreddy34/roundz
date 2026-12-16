import type { Server as HttpServer } from "node:http";
import { Server, type Socket } from "socket.io";
import { createAdapter } from "@socket.io/redis-adapter";
import { z } from "zod";
import type { RoundStage } from "@prisma/client";
import { prisma } from "../db.js";
import { createRedis, redis } from "../redis.js";
import { COOKIE, isReadyMember, readCookie, userFromToken } from "../auth.js";
import { k } from "./keys.js";
import { INTRO_MAX_CHARS, RECONNECT_GRACE_MS } from "./config.js";
import { currentSession, isLive } from "./sessions.js";
import { ageBandLabel, ageOn, fitsAgeBand, normalizeUsername, usernameProblem } from "../identity.js";
import { isBlockedBetween } from "../safety.js";
import { allowedOrigins } from "../origins.js";
import { allow, TOO_MANY, type LimitName } from "../limits.js";

/** A refusal whose message is written for the member and is safe to show them. */
class Refusal extends Error {}
import {
  applyBlock, computeState, expireRound, joinRoom, leaveRoom, newNotify, pairRoom, pairWaiting, RoomBusyError, submitIntro, vote,
  type Notify, type Profile,
} from "./engine.js";

type Ack = (res: { ok: boolean; error?: string }) => void;

const userRoom = (id: string) => `u:${id}`;

/** Lets HTTP routes reach live rooms: end a round after a block, or remove a suspended member. */
export const live = {
  block: async (_a: string, _b: string) => {},
  kick: async (_userId: string) => {},
};

export function attachSockets(httpServer: HttpServer) {
  // CLIENT_ORIGIN: the website's address when it's served from another domain (e.g. Vercel).
  const io = new Server(httpServer, { serveClient: false, cors: { origin: allowedOrigins(), credentials: true } });
  const pub = createRedis();
  io.adapter(createAdapter(pub, pub.duplicate()));

  /** Sends fresh state and events to everyone an engine call affected. */
  async function flush(n: Notify) {
    const session = await currentSession();
    const states = await Promise.all([...n.users].map(async (uid) => [uid, await computeState(session, uid)] as const));
    // Results first, so "It's a match" arrives before the next round starts.
    for (const e of n.events) io.to(userRoom(e.userId)).emit(e.name, e.payload);
    for (const [uid, state] of states) io.to(userRoom(uid)).emit("state", state);
  }

  async function run<R>(fn: (n: Notify) => Promise<R>): Promise<R> {
    const n = newNotify();
    const out = await fn(n);
    await flush(n);
    return out;
  }

  live.block = async (a, b) => {
    const session = await currentSession();
    await run((n) => applyBlock(session, a, b, n));
    // Their chat (if any) disappears from both lists.
    io.to([userRoom(a), userRoom(b)]).emit("matches:changed");
  };
  live.kick = async (userId) => {
    const session = await currentSession();
    if (session) await run((n) => leaveRoom(session, userId, n));
    io.in(userRoom(userId)).disconnectSockets(true);
  };

  /* ----- who can connect: approved members with a finished profile ----- */
  io.use(async (socket, next) => {
    const fromAuth = typeof socket.handshake.auth?.token === "string" ? socket.handshake.auth.token : "";
    const user = fromAuth
      ? await userFromToken(fromAuth, ["session", "socket"])
      : await userFromToken(readCookie(socket.handshake.headers.cookie, COOKIE) ?? "");
    if (!user || !(await isReadyMember(user))) {
      next(new Error("not_allowed"));
      return;
    }
    const profile: Profile = {
      id: user.id,
      firstName: user.firstName!,
      gender: user.gender!,
      interestedIn: user.interestedIn!,
      avatarUrl: user.avatarUrl,
      lat: user.lat,
      lng: user.lng,
      placeKey: user.placeKey,
    };
    socket.data.user = profile;
    socket.data.version = user.tokenVersion;
    next();
  });

  /*
   * ----- presence: people with no connection leave their room after a grace period -----
   * Checked against Redis and every server's sockets, not in-memory timers,
   * so it still works after a restart or deploy, and across several servers.
   */
  async function sweepPresence() {
    const session = await currentSession();
    if (!session) return;
    const sid = session.id;
    const inRooms = await redis.hkeys(k.userRoom(sid));
    if (inRooms.length === 0) return;
    const online = new Set((await io.fetchSockets()).map((s) => (s.data.user as Profile).id));
    const now = Date.now();
    for (const uid of inRooms) {
      if (online.has(uid)) {
        await redis.hdel(k.offline(sid), uid);
        continue;
      }
      const since = await redis.hget(k.offline(sid), uid);
      if (!since) {
        await redis.hset(k.offline(sid), uid, now);
      } else if (now - Number(since) > RECONNECT_GRACE_MS) {
        await redis.hdel(k.offline(sid), uid);
        await run((n) => leaveRoom(session, uid, n));
      }
    }
  }

  let sweepingPresence = false;
  setInterval(async () => {
    if (sweepingPresence) return;
    sweepingPresence = true;
    await sweepPresence().catch(console.error);
    sweepingPresence = false;
  }, 5_000);

  /* Safety net: pairs people at any table where pairing was skipped because the table was busy. */
  let sweepingPairs = false;
  setInterval(async () => {
    if (sweepingPairs) return;
    sweepingPairs = true;
    const session = await currentSession().catch(() => null);
    if (session && isLive(session)) await run((n) => pairWaiting(session, n)).catch(console.error);
    sweepingPairs = false;
  }, 5_000);

  /**
   * Checked on every action, not only when connecting: a member whose approval is withdrawn, or who
   * is signed out everywhere, is stopped at their next action and disconnected.
   */
  async function stillAllowed(socket: Socket, ack?: Ack) {
    const now = await prisma.user.findUnique({ where: { id: socket.data.user.id }, select: { status: true, tokenVersion: true } });
    if (now?.status === "APPROVED" && now.tokenVersion === socket.data.version) return true;
    ack?.({ ok: false, error: "not_allowed" });
    socket.disconnect(true);
    return false;
  }

  /** Wraps a handler: runs it, answers the client's ack, and never crashes the socket. */
  function handle<T>(socket: Socket, limit: LimitName, schema: z.ZodType<T>, fn: (data: T, user: Profile, n: Notify) => Promise<void | Record<string, unknown>>) {
    return async (raw: unknown, ack?: Ack) => {
      if (!(await allow(limit, socket.data.user.id))) {
        ack?.({ ok: false, error: TOO_MANY });
        return;
      }
      if (!(await stillAllowed(socket, ack))) return;
      const parsed = schema.safeParse(raw ?? {});
      if (!parsed.success) {
        ack?.({ ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input" });
        return;
      }
      // Counted at the start and the end, so the first snapshot can tell an action overlapped it.
      socket.data.actions = (socket.data.actions ?? 0) + 1;
      try {
        const extra = await run((n) => fn(parsed.data, socket.data.user, n));
        ack?.({ ok: true, ...(extra ?? {}) });
      } catch (err) {
        // Only our own messages go back to the app; anything else (a database error, say) stays in the log.
        const friendly = err instanceof Refusal || err instanceof RoomBusyError;
        if (!friendly) console.error(err);
        ack?.({ ok: false, error: friendly ? err.message : "Something went wrong" });
      } finally {
        socket.data.actions += 1;
      }
    };
  }

  io.on("connection", (socket) => {
    const user: Profile = socket.data.user;
    socket.join(userRoom(user.id));
    // Every handler is attached before anything is awaited. A letter, vote or message the app held
    // while offline arrives the instant it reconnects, and must not land before anyone is listening.

    socket.on(
      "room:join",
      // `near`: "someone in mind", a member's @username. Answers { waiting: true } until a chair at their table is free.
      handle(socket, "join", z.object({ near: z.string().max(40).optional() }), async (d, u, n) => {
        const session = await currentSession();
        if (!session || !isLive(session)) throw new Refusal("The session isn't open right now");
        let nearId: string | undefined;
        if (d.near?.trim()) {
          const name = normalizeUsername(d.near);
          const problem = usernameProblem(name);
          if (problem) throw new Refusal(problem);
          const target = await prisma.user.findUnique({ where: { username: name }, select: { id: true, status: true } });
          if (!target || target.status !== "APPROVED") throw new Refusal("No member has that username");
          if (target.id === u.id) throw new Refusal("That's you");
          nearId = target.id;
        }
        const { birthDate } = await prisma.user.findUniqueOrThrow({ where: { id: u.id }, select: { birthDate: true } });
        if (!birthDate || !fitsAgeBand(ageOn(birthDate), session)) {
          throw new Refusal(`This session is for ${ageBandLabel(session)!.toLowerCase()}`);
        }
        const seated = await joinRoom(session, u, n, nearId);
        if (!seated) return { waiting: true };
        // Answer "you're seated" now; pairing follows on its own and sends its own updates.
        setImmediate(() => void run((pn) => pairRoom(session, seated, pn)).catch(console.error));
      }),
    );

    socket.on(
      "room:leave",
      handle(socket, "leave", z.object({}), async (_d, u, n) => {
        const session = await currentSession();
        if (session) await leaveRoom(session, u.id, n);
      }),
    );

    socket.on(
      "round:intro",
      handle(
        socket,
        "intro",
        z.object({ text: z.string().trim().min(1, "Write something first").max(INTRO_MAX_CHARS) }),
        async (d, u, n) => {
          const session = await currentSession();
          if (session) await submitIntro(session, u.id, d.text, n);
        },
      ),
    );

    socket.on(
      "round:vote",
      handle(socket, "vote", z.object({ choice: z.enum(["LIKE", "PASS"]) }), async (d, u, n) => {
        const session = await currentSession();
        if (session) await vote(session, u.id, d.choice, n);
      }),
    );

    /* ----- chat ----- */
    socket.on("chat:send", async (raw: unknown, ack?: Ack) => {
      if (!(await allow("chat", user.id))) {
        ack?.({ ok: false, error: TOO_MANY });
        return;
      }
      if (!(await stillAllowed(socket, ack))) return;
      const parsed = z.object({ matchId: z.string(), body: z.string().trim().min(1).max(2000) }).safeParse(raw);
      if (!parsed.success) {
        ack?.({ ok: false, error: "Message can't be empty" });
        return;
      }
      const match = await prisma.match.findUnique({ where: { id: parsed.data.matchId } });
      if (!match || (match.userAId !== user.id && match.userBId !== user.id)) {
        ack?.({ ok: false, error: "Chat not found" });
        return;
      }
      if (await isBlockedBetween(match.userAId, match.userBId)) {
        ack?.({ ok: false, error: "This conversation is closed" });
        return;
      }
      const message = await prisma.message.create({
        data: { matchId: match.id, senderId: user.id, body: parsed.data.body },
      });
      io.to([userRoom(match.userAId), userRoom(match.userBId)]).emit("chat:message", message);
      ack?.({ ok: true });
    });

    // The first snapshot goes out last, once the handlers above are listening. If an action ran
    // while it was being worked out, work it out again, so an older snapshot never follows a newer one.
    void (async () => {
      for (let tries = 0; tries < 5; tries++) {
        const before = socket.data.actions ?? 0;
        const state = await computeState(await currentSession(), user.id);
        if ((socket.data.actions ?? 0) === before && before % 2 === 0) {
          socket.emit("state", state);
          return;
        }
        await new Promise((r) => setTimeout(r, 50));
      }
    })().catch(console.error);
  });

  /* ----- deadlines: any server may pick one up, but ZREM lets only one handle it ----- */
  let sweeping = false;
  setInterval(async () => {
    if (sweeping) return;
    sweeping = true;
    try {
      const due = await redis.zrangebyscore(k.deadlines, 0, Date.now(), "LIMIT", 0, 50);
      for (const member of due) {
        if ((await redis.zrem(k.deadlines, member)) !== 1) continue;
        const [roundId, stage] = member.split(":") as [string, RoundStage];
        await run((n) => expireRound(roundId, stage, n)).catch(async (err) => {
          // A busy table: try again in a second rather than leave the round running forever.
          if (err instanceof RoomBusyError) await redis.zadd(k.deadlines, Date.now() + 1000, member);
          else console.error(err);
        });
      }
    } catch (err) {
      console.error(err);
    } finally {
      sweeping = false;
    }
  }, 500);

  return io;
}
