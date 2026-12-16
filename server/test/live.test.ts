import { createServer, type Server as HttpServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { io as connect, type Socket } from "socket.io-client";
import type { Server } from "socket.io";
import { createApp } from "../src/app.js";
import { attachSockets } from "../src/live/socket.js";
import { expireRound, newNotify } from "../src/live/engine.js";
import { prisma } from "../src/db.js";
import { signSocketToken, signToken } from "../src/auth.js";
import { clearSessionCache, currentSession } from "../src/live/sessions.js";
import { ROOM_SIZE } from "../src/live/config.js";
import { as, http, liveSession, makeAdmin, makeMan, makeMatch, makeTheme, makeUser, sleep, until } from "./helpers.js";

/* A real server on a random port, with real sockets. Rounds are 3s + 3s here (see vitest.config.ts). */
let server: HttpServer;
let ioServer: Server;
let url = "";
const clients: Socket[] = [];

beforeAll(async () => {
  server = createServer(createApp());
  ioServer = attachSockets(server);
  await new Promise<void>((r) => server.listen(0, r));
  url = `http://localhost:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => {
  ioServer.close();
  await new Promise((r) => server.close(r));
});
afterEach(() => {
  clients.splice(0).forEach((c) => c.close());
});

type State = { phase: string; room: { id: string; memberCount: number } | null; round: null | Record<string, any> };
type Client = { s: Socket; states: State[]; ended: any[]; messages: any[]; counts: { roomId: string; memberCount: number }[]; changed: number; last: () => State | undefined; error?: string };

async function join(user: { id: string }, opts: { viaToken?: boolean } = {}): Promise<Client> {
  const s = connect(url, {
    transports: ["websocket"],
    reconnection: false,
    ...(opts.viaToken ? { auth: { token: signSocketToken(user.id) } } : { extraHeaders: { cookie: `rz_session=${signToken(user.id)}` } }),
  });
  clients.push(s);
  const c: Client = { s, states: [], ended: [], messages: [], counts: [], changed: 0, last: () => c.states.at(-1) };
  s.on("state", (x) => c.states.push(x));
  s.on("round:ended", (x) => c.ended.push(x));
  s.on("chat:message", (x) => c.messages.push(x));
  s.on("matches:changed", () => c.changed++);
  s.on("room:count", (x) => c.counts.push(x));
  await new Promise<void>((resolve) => {
    s.on("connect", () => resolve());
    s.on("connect_error", (e) => ((c.error = e.message), resolve()));
  });
  if (!c.error) await until(() => c.states.length > 0, 3000, "first state");
  return c;
}
const emit = (c: Client, event: string, payload: unknown = {}) =>
  new Promise<{ ok: boolean; error?: string }>((r) => c.s.emit(event, payload, r));
const sit = async (c: Client) => {
  const res = await emit(c, "room:join");
  expect(res).toEqual({ ok: true });
};
const partnerOf = (c: Client) => c.last()?.round?.partner;

describe("connecting", () => {
  it("refuses people who aren't approved members", async () => {
    const c = await join(await makeUser({ status: "PENDING" }));
    expect(c.error).toBe("not_allowed");
    const few = await join(await makeUser({ photos: 2 }));
    expect(few.error).toBe("not_allowed");
  });

  it("accepts the login cookie or a short-lived socket token", async () => {
    await liveSession();
    expect((await join(await makeUser())).last()?.phase).toBe("OUTSIDE");
    expect((await join(await makeUser(), { viaToken: true })).last()?.phase).toBe("OUTSIDE");
  });

  it("says when there's no session, or it hasn't started", async () => {
    const u = await makeUser();
    expect((await join(u)).last()?.phase).toBe("NO_SESSION");
    const theme = await makeTheme();
    await prisma.session.create({ data: { themeId: theme.id, startsAt: new Date(Date.now() + 3600_000), endsAt: new Date(Date.now() + 7200_000) } });
    clearSessionCache();
    const c = await join(u);
    expect(c.last()?.phase).toBe("NOT_STARTED");
    expect(await emit(c, "room:join")).toEqual({ ok: false, error: "The session isn't open right now" });
  });

  it("never keeps a session lookup that started before the sessions changed", async () => {
    // A background check is mid-lookup when an admin saves a session and the cache is cleared.
    const inFlight = currentSession();
    clearSessionCache();
    expect(await inFlight).toBeNull();
    const theme = await makeTheme();
    const s = await prisma.session.create({ data: { themeId: theme.id, startsAt: new Date(Date.now() - 1000), endsAt: new Date(Date.now() + 3600_000) } });
    expect((await currentSession())?.id).toBe(s.id);
  });
});

describe("age-banded sessions", () => {
  /** A date of birth that makes someone `age` today. */
  const bornAgo = (age: number) => new Date(Date.UTC(new Date().getUTCFullYear() - age, 0, 1));

  it("only seats people whose age is in the session's range", async () => {
    await liveSession(10, { minAge: 18, maxAge: 25 });
    const young = await join(await makeUser({ birthDate: bornAgo(22) }));
    await sit(young);
    const older = await join(await makeMan({ birthDate: bornAgo(31) }));
    expect(await emit(older, "room:join")).toEqual({ ok: false, error: "This session is for ages 18–25" });
    expect(older.last()?.room).toBeNull();
  });

  it("has no upper limit when only a youngest age is set", async () => {
    await liveSession(10, { minAge: 30 });
    await sit(await join(await makeUser({ birthDate: bornAgo(64) })));
    const c = await join(await makeMan({ birthDate: bornAgo(29) }));
    expect(await emit(c, "room:join")).toEqual({ ok: false, error: "This session is for ages 30+" });
  });
});

describe("someone in mind", () => {
  const near = (c: Client, username: string) =>
    new Promise<{ ok: boolean; waiting?: boolean; error?: string }>((r) => c.s.emit("room:join", { near: username }, r));
  const roomOf = (c: Client) => c.last()?.room?.id;

  it("waits until the person is seated and a chair is free at their table, then seats you there", async () => {
    await liveSession();
    const target = await makeUser({ username: "the.one" });
    const me = await join(await makeMan());

    // Not at a table yet: wait, nothing else happens.
    expect(await near(me, "@The.One")).toEqual({ ok: true, waiting: true });
    expect(me.last()?.room).toBeNull();

    // They sit at a table that fills up: still waiting.
    const ct = await join(target);
    await sit(ct);
    const others: Client[] = [];
    for (let i = 0; i < ROOM_SIZE - 1; i++) {
      const c = await join(await (i % 2 ? makeUser() : makeMan()));
      await sit(c);
      others.push(c);
    }
    expect(others.every((c) => roomOf(c) === roomOf(ct))).toBe(true);
    expect(await near(me, "the.one")).toEqual({ ok: true, waiting: true });

    // A chair opens: you're seated at their table.
    await emit(others[0]!, "room:leave");
    expect(await near(me, "the.one")).toEqual({ ok: true });
    await until(() => roomOf(me), 3000, "a seat");
    expect(roomOf(me)).toBe(roomOf(ct));
  });

  it("seats you at their table straight away when a chair is free", async () => {
    await liveSession();
    const target = await makeUser({ username: "near.me" });
    const ct = await join(target);
    await sit(ct);
    const me = await join(await makeUser());
    expect(await near(me, "near.me")).toEqual({ ok: true });
    await until(() => roomOf(me), 3000, "a seat");
    expect(roomOf(me)).toBe(roomOf(ct));
  });

  it("never seats you with someone who blocked you, and never says so", async () => {
    await liveSession();
    const target = await makeUser({ username: "blocked.me" });
    const meUser = await makeMan();
    await prisma.block.create({ data: { blockerId: target.id, blockedId: meUser.id } });
    await sit(await join(target));
    const me = await join(meUser);
    expect(await near(me, "blocked.me")).toEqual({ ok: true, waiting: true });
  });

  it("explains a username that can't be found", async () => {
    await liveSession();
    const me = await join(await makeUser({ username: "its.me" }));
    expect(await near(me, "nobody.here")).toEqual({ ok: false, error: "No member has that username" });
    expect(await near(me, "its.me")).toEqual({ ok: false, error: "That's you" });
  });
});

describe("taking a seat and pairing", () => {
  it("seats you and waits until someone who fits arrives", async () => {
    await liveSession();
    const a = await join(await makeUser());
    await sit(a);
    expect(a.last()?.phase).toBe("WAITING");
    expect(a.last()?.room?.memberCount).toBe(1);
  });

  it("pairs a woman and a man who fit, showing name, bio, place and a rough distance only", async () => {
    await liveSession();
    const wen = await makeUser({ firstName: "Wen", bio: "loves maps", lat: 12.97, lng: 77.59 });
    const raj = await makeMan({ firstName: "Raj", bio: "chef", placeKey: "x college", placeName: "X College", lat: 12.97, lng: 77.62 });
    const a = await join(wen);
    const b = await join(raj);
    await sit(a);
    await sit(b);
    await until(() => a.last()?.round && b.last()?.round, 3000, "round");
    expect(partnerOf(a)).toMatchObject({ id: raj.id, firstName: "Raj", bio: "chef", place: { kind: "COLLEGE", name: "X College" }, distance: "Under 5 km away" });
    expect(partnerOf(a)?.photos).toHaveLength(3);
    expect(partnerOf(b)?.firstName).toBe("Wen");
    expect(JSON.stringify(a.states)).not.toMatch(/"lat"|"lng"|77\.6/);
    expect(a.last()?.round?.stage).toBe("INTRO");
  });

  it("answers an event sent the instant the connection opens (a letter held while offline isn't lost)", async () => {
    await liveSession();
    const wen = await makeUser();
    for (let i = 0; i < 5; i++) {
      const s = connect(url, { transports: ["websocket"], reconnection: false, forceNew: true, auth: { token: signSocketToken(wen.id) } });
      clients.push(s);
      // Queued before the connection is open, so it is sent the moment it opens, like a reconnect.
      const answer = new Promise((r) => s.emit("round:vote", { choice: "MAYBE" }, r));
      await expect(Promise.race([answer, sleep(3000).then(() => "no answer")])).resolves.toMatchObject({ ok: false });
      s.close();
    }
  });

  it("keeps the distance label fixed for the round, however the partner moves their own location", async () => {
    await liveSession();
    const wen = await makeUser({ firstName: "Wen", lat: 17.45, lng: 78.38 });
    const raj = await makeMan({ firstName: "Raj", lat: 17.45, lng: 78.42 });
    const a = await join(wen);
    const b = await join(raj);
    await sit(a);
    await sit(b);
    await until(() => a.last()?.round && b.last()?.round, 3000, "round");
    expect(partnerOf(b)?.distance).toBe("Under 5 km away");
    // Raj moves his saved location right next to Wen, then far away: the label must not change.
    for (const spot of [{ lat: 17.45, lng: 78.38 }, { lat: 28.6, lng: 77.2 }]) {
      await http().put("/api/me/location").set(as(raj)).send(spot);
      const st = (await http().get("/api/room/state").set(as(raj))).body;
      expect(st.round.partner.distance).toBe("Under 5 km away");
    }
  });

  it("doesn't pair people who don't fit", async () => {
    await liveSession();
    const a = await join(await makeUser());
    const b = await join(await makeUser()); // two women who like men
    await sit(a);
    await sit(b);
    await sleep(500);
    expect(a.last()?.phase).toBe("WAITING");
    expect(b.last()?.phase).toBe("WAITING");
  });

  it("puts people arriving together at the same table", async () => {
    await liveSession();
    const a = await join(await makeUser());
    const b = await join(await makeMan());
    await Promise.all([sit(a), sit(b)]);
    await until(() => a.last()?.round, 3000, "round");
    expect(a.last()?.room?.id).toBe(b.last()?.room?.id);
  });

  it("opens a new table once one has 10 people", async () => {
    await liveSession();
    const people = [];
    for (let i = 0; i < 11; i++) people.push(await join(await makeUser()));
    for (const p of people) await sit(p);
    const tables = new Set(people.map((p) => p.last()?.room?.id));
    expect(tables.size).toBe(2);
  });

  it("seats everyone who arrives at the same moment, with no table over 10 and no 'busy' errors", async () => {
    await liveSession();
    const people = [];
    for (let i = 0; i < 25; i++) people.push(await join(i % 2 ? await makeMan() : await makeUser()));
    const answers = await Promise.all(people.map((p) => emit(p, "room:join")));
    expect(answers.every((a) => a.ok)).toBe(true);
    await until(() => people.every((p) => p.last()?.room), 3000, "everyone seated");
    const perTable = new Map<string, number>();
    for (const p of people) perTable.set(p.last()!.room!.id, (perTable.get(p.last()!.room!.id) ?? 0) + 1);
    expect([...perTable.values()].every((n) => n <= ROOM_SIZE)).toBe(true);
    expect(perTable.size).toBe(3);
  });

  it("tells the others at the table the new head count when someone sits down or leaves", async () => {
    await liveSession();
    const a = await join(await makeUser());
    const b = await join(await makeUser());
    await sit(a);
    await sit(b);
    await until(() => a.counts.some((x) => x.memberCount === 2), 3000, "count of 2");
    expect(a.counts.at(-1)).toEqual({ roomId: a.last()?.room?.id, memberCount: 2 });
    await emit(b, "room:leave");
    await until(() => a.counts.at(-1)?.memberCount === 1, 3000, "count back to 1");
  });

  it("pairs someone from the same place before whoever waited longest", async () => {
    await liveSession();
    const far = await join(await makeMan({ firstName: "Far" }));
    const same = await join(await makeMan({ firstName: "Same", placeKey: "x college" }));
    await sit(far);
    await sit(same);
    const wen = await join(await makeUser({ placeKey: "x college" }));
    await sit(wen);
    await until(() => wen.last()?.round, 3000, "round");
    expect(partnerOf(wen)?.firstName).toBe("Same");
  });

  it("pairs the nearest person when no one shares a place", async () => {
    await liveSession();
    const far = await join(await makeMan({ firstName: "Far", lat: 28.61, lng: 77.2 }));
    const near = await join(await makeMan({ firstName: "Near", lat: 12.97, lng: 77.62 }));
    await sit(far);
    await sit(near);
    const wen = await join(await makeUser({ lat: 12.97, lng: 77.59 }));
    await sit(wen);
    await until(() => wen.last()?.round, 3000, "round");
    expect(partnerOf(wen)?.firstName).toBe("Near");
  });

  it("never pairs people who already matched before", async () => {
    await liveSession();
    const wen = await makeUser();
    const raj = await makeMan();
    await makeMatch(wen, raj);
    const a = await join(wen);
    const b = await join(raj);
    await sit(a);
    await sit(b);
    await sleep(500);
    expect(a.last()?.round).toBeNull();
  });

  it("never pairs people when either blocked the other", async () => {
    await liveSession();
    const wen = await makeUser();
    const raj = await makeMan();
    await prisma.block.create({ data: { blockerId: raj.id, blockedId: wen.id } });
    const a = await join(wen);
    const b = await join(raj);
    await sit(a);
    await sit(b);
    await sleep(500);
    expect(a.last()?.round).toBeNull();
  });

  it("won't start a round that can't finish before the session ends", async () => {
    const theme = await makeTheme();
    await prisma.session.create({ data: { themeId: theme.id, startsAt: new Date(Date.now() - 1000), endsAt: new Date(Date.now() + 4000) } });
    clearSessionCache();
    const a = await join(await makeUser());
    const b = await join(await makeMan());
    await sit(a);
    await sit(b);
    await sleep(500);
    expect(a.last()?.round).toBeNull();
  });
});

async function pairUp() {
  await liveSession();
  const wenU = await makeUser({ firstName: "Wen" });
  const rajU = await makeMan({ firstName: "Raj" });
  const a = await join(wenU);
  const b = await join(rajU);
  await sit(a);
  await sit(b);
  await until(() => a.last()?.round && b.last()?.round, 3000, "round");
  return { a, b, wenU, rajU };
}

describe("a round", () => {
  it("keeps letters private until both are written, then moves to deciding", async () => {
    const { a, b } = await pairUp();
    expect(await emit(a, "round:intro", { text: "Hi Raj" })).toEqual({ ok: true });
    await until(() => b.last()?.round?.partnerIntroDone, 2000, "partner done");
    expect(b.last()?.round?.partnerIntro).toBeNull();
    await emit(b, "round:intro", { text: "Hi Wen" });
    await until(() => a.last()?.round?.stage === "SWIPE", 2000, "swipe");
    expect(a.last()?.round?.partnerIntro).toBe("Hi Wen");
    expect(b.last()?.round?.partnerIntro).toBe("Hi Raj");
  });

  it("refuses an empty or too-long letter", async () => {
    const { a } = await pairUp();
    expect((await emit(a, "round:intro", { text: "   " })).ok).toBe(false);
    expect((await emit(a, "round:intro", { text: "x".repeat(501) })).ok).toBe(false);
  });

  it("makes a match when both like, with a chat", async () => {
    const { a, b, wenU, rajU } = await pairUp();
    await emit(a, "round:intro", { text: "Hi" });
    await emit(b, "round:intro", { text: "Hey" });
    await until(() => a.last()?.round?.stage === "SWIPE", 2000);
    await emit(a, "round:vote", { choice: "LIKE" });
    await emit(b, "round:vote", { choice: "LIKE" });
    await until(() => a.ended.length && b.ended.length, 2000, "results");
    expect(a.ended[0]).toMatchObject({ outcome: "MATCH", partnerName: "Raj" });
    expect(a.ended[0].matchId).toBeTruthy();
    const [userAId, userBId] = [wenU.id, rajU.id].sort();
    expect(await prisma.match.findUnique({ where: { userAId_userBId: { userAId: userAId!, userBId: userBId! } } })).toBeTruthy();
  });

  it("ends with the real result when the deadline passes after both voted", async () => {
    const { a, b, wenU, rajU } = await pairUp();
    await emit(a, "round:intro", { text: "Hi" });
    await emit(b, "round:intro", { text: "Hey" });
    await until(() => a.last()?.round?.stage === "SWIPE", 2000);
    // Both votes saved, but the round not ended yet: what happens when the table was busy at the second vote.
    const roundId = a.last()!.round!.id as string;
    await prisma.round.update({ where: { id: roundId }, data: { voteA: "LIKE", voteB: "LIKE" } });
    await expireRound(roundId, "SWIPE", newNotify());
    expect(await prisma.round.findUnique({ where: { id: roundId } })).toMatchObject({ stage: "DONE", outcome: "MATCH" });
    const [userAId, userBId] = [wenU.id, rajU.id].sort();
    expect(await prisma.match.findUnique({ where: { userAId_userBId: { userAId: userAId!, userBId: userBId! } } })).toBeTruthy();
  });

  it("is no match when either passes, and the other isn't told who passed", async () => {
    const { a, b } = await pairUp();
    await emit(a, "round:intro", { text: "Hi" });
    await emit(b, "round:intro", { text: "Hey" });
    await until(() => a.last()?.round?.stage === "SWIPE", 2000);
    await emit(a, "round:vote", { choice: "LIKE" });
    await sleep(200);
    expect(b.last()?.round?.myVote).toBeNull(); // Raj can't see Wen's vote
    await emit(b, "round:vote", { choice: "PASS" });
    await until(() => a.ended.length && b.ended.length, 2000);
    expect(a.ended[0].outcome).toBe("NO_MATCH");
    expect(b.ended[0].outcome).toBe("NO_MATCH");
    expect(await prisma.match.count()).toBe(0);
  });

  it("puts both back to waiting at the same table afterwards", async () => {
    const { a, b } = await pairUp();
    await emit(a, "round:intro", { text: "Hi" });
    await emit(b, "round:intro", { text: "Hey" });
    await until(() => a.last()?.round?.stage === "SWIPE", 2000);
    await emit(a, "round:vote", { choice: "PASS" });
    await emit(b, "round:vote", { choice: "PASS" });
    await until(() => a.last()?.phase === "WAITING", 2000);
    expect(a.last()?.room?.id).toBe(b.last()?.room?.id);
  });

  it("expires when letters aren't written in time", async () => {
    const { a, b } = await pairUp();
    await until(() => a.ended.length && b.ended.length, 6000, "expiry");
    expect(a.ended[0].outcome).toBe("EXPIRED");
  });

  it("ends for the partner when someone leaves, saying they left", async () => {
    const { a, b } = await pairUp();
    await emit(a, "room:leave");
    await until(() => b.ended.length, 2000);
    expect(b.ended[0]).toMatchObject({ outcome: "EXPIRED", partnerLeft: true });
    expect(a.last()?.phase).toBe("OUTSIDE");
  });

  it("ends right away when one blocks the other, shown as plain no-match", async () => {
    const { a, b, rajU } = await pairUp();
    const res = await http().post("/api/blocks").set(as({ id: (await prisma.user.findFirst({ where: { firstName: "Wen" } }))!.id })).send({ userId: rajU.id });
    expect(res.status).toBe(200);
    await until(() => a.ended.length && b.ended.length, 2000);
    expect(b.ended[0]).toMatchObject({ outcome: "NO_MATCH", partnerLeft: false });
  });
});

describe("chat", () => {
  async function matched() {
    await liveSession();
    const wen = await makeUser();
    const raj = await makeMan();
    const { match } = await makeMatch(wen, raj);
    const a = await join(wen);
    const b = await join(raj);
    return { a, b, wen, raj, match };
  }

  it("delivers a message to both people and saves it", async () => {
    const { a, b, match } = await matched();
    expect(await emit(a, "chat:send", { matchId: match.id, body: " hello " })).toEqual({ ok: true });
    await until(() => b.messages.length && a.messages.length, 2000);
    expect(b.messages[0]).toMatchObject({ matchId: match.id, body: "hello" });
    expect(await prisma.message.count()).toBe(1);
  });

  it("stops one person flooding a chat, without blocking normal chatting", async () => {
    const { a, b, match } = await matched();
    const answers = await Promise.all(Array.from({ length: 40 }, (_, i) => emit(a, "chat:send", { matchId: match.id, body: `msg ${i}` })));
    expect(answers.filter((x) => x.ok)).toHaveLength(30);
    expect(answers.find((x) => !x.ok)?.error).toMatch(/doing that a lot/);
    expect(await prisma.message.count()).toBe(30);
    // The other person is counted separately.
    expect(await emit(b, "chat:send", { matchId: match.id, body: "hi" })).toEqual({ ok: true });
  });

  it("an open connection stops working once approval is withdrawn", async () => {
    const { a, b, wen, match } = await matched();
    let gone = false;
    a.s.on("disconnect", () => (gone = true));
    // Even without the admin screen's kick (a change made straight in the database, say):
    await prisma.user.update({ where: { id: wen.id }, data: { status: "CHANGES_REQUESTED" } });
    expect(await emit(a, "chat:send", { matchId: match.id, body: "still here?" })).toEqual({ ok: false, error: "not_allowed" });
    await until(() => gone, 2000, "disconnect");
    expect(await prisma.message.count()).toBe(0);
    expect(b.messages).toHaveLength(0);
  });

  it("asking a connected member for changes takes them off the live table at once", async () => {
    const { a, wen } = await matched();
    const admin = await makeAdmin();
    let gone = false;
    a.s.on("disconnect", () => (gone = true));
    await http().patch(`/api/admin/members/${wen.id}`).set(as(admin)).send({ status: "CHANGES_REQUESTED" });
    await until(() => gone, 3000, "kick");
  });

  it("never sends the app the inside of a server error", async () => {
    await liveSession();
    const c = await join(await makeUser());
    const spy = vi.spyOn(prisma.user, "findUniqueOrThrow").mockRejectedValueOnce(new Error("connection to db-host-17:5432 refused"));
    const answer = await emit(c, "room:join", {});
    spy.mockRestore();
    expect(answer).toEqual({ ok: false, error: "Something went wrong" });
  });

  it("refuses an empty message, or a chat that isn't mine", async () => {
    const { a, match } = await matched();
    expect((await emit(a, "chat:send", { matchId: match.id, body: "  " })).ok).toBe(false);
    const outsider = await join(await makeMan());
    expect(await emit(outsider, "chat:send", { matchId: match.id, body: "hi" })).toEqual({ ok: false, error: "Chat not found" });
  });

  it("closes once either blocks, and tells both to refresh their letters", async () => {
    const { a, b, wen, raj, match } = await matched();
    await http().post("/api/blocks").set(as(raj)).send({ userId: wen.id });
    await until(() => a.changed && b.changed, 2000);
    expect(await emit(a, "chat:send", { matchId: match.id, body: "hi?" })).toEqual({ ok: false, error: "This conversation is closed" });
  });
});

describe("suspension", () => {
  it("removes a suspended member from live rooms and keeps them out", async () => {
    await liveSession();
    const admin = await makeAdmin();
    const bad = await makeMan();
    const c = await join(bad);
    await sit(c);
    let disconnected = false;
    c.s.on("disconnect", () => (disconnected = true));
    await http().patch(`/api/admin/members/${bad.id}`).set(as(admin)).send({ status: "REJECTED" });
    // Their short-lived socket token can't be used to come straight back.
    const back = connect(url, { transports: ["websocket"], reconnection: false, forceNew: true, auth: { token: signSocketToken(bad.id) } });
    const refused = await new Promise<string>((ok) => back.on("connect_error", (e) => ok(e.message)).on("connect", () => ok("connected")));
    back.close();
    expect(refused).not.toBe("connected");
    await until(() => disconnected, 3000, "kick");
    expect((await join(bad)).error).toBe("not_allowed");
  });
});
