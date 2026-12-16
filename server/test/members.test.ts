import { describe, expect, it } from "vitest";
import { prisma } from "../src/db.js";
import { as, http, liveSession, makeMan, makeMatch, makeUser } from "./helpers.js";

describe("members-only areas", () => {
  it.each([
    ["pending", { status: "PENDING" as const }],
    ["rejected", { status: "REJECTED" as const }],
    ["without 3 photos", { photos: 2 }],
    ["with an unfinished profile", { complete: false }],
  ])("are closed to someone %s", async (_label, opts) => {
    const u = await makeUser(opts);
    expect((await http().get("/api/matches").set(as(u))).status).toBe(403);
  });
});

describe("matches and chats", () => {
  it("lists my matches with the partner's name, bio and photos", async () => {
    const a = await makeUser({ bio: "a bio" });
    const b = await makeMan({ firstName: "Kabir", bio: "b bio" });
    const { match } = await makeMatch(a, b);
    const res = await http().get("/api/matches").set(as(a));
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0]).toMatchObject({ id: match.id, partner: { id: b.id, firstName: "Kabir", bio: "b bio" }, lastMessage: null });
    expect(res.body[0].partner.photos).toHaveLength(3);
  });

  it("shows the last message", async () => {
    const a = await makeUser();
    const b = await makeMan();
    const { match } = await makeMatch(a, b);
    await prisma.message.create({ data: { matchId: match.id, senderId: b.id, body: "first" } });
    await prisma.message.create({ data: { matchId: match.id, senderId: a.id, body: "second" } });
    const res = await http().get("/api/matches").set(as(b));
    expect(res.body[0].lastMessage.body).toBe("second");
  });

  it("a long chat opens with its newest 500 messages", async () => {
    const a = await makeUser();
    const b = await makeMan();
    const { match } = await makeMatch(a, b);
    const start = Date.now() - 600_000;
    await prisma.message.createMany({
      data: Array.from({ length: 510 }, (_, i) => ({ matchId: match.id, senderId: a.id, body: `m${i}`, createdAt: new Date(start + i * 1000) })),
    });
    const bodies = (await http().get(`/api/matches/${match.id}/messages`).set(as(b))).body.messages.map((m: { body: string }) => m.body);
    expect(bodies).toHaveLength(500);
    expect(bodies[0]).toBe("m10");
    expect(bodies.at(-1)).toBe("m509");
  });

  it("opens a chat's messages in order", async () => {
    const a = await makeUser();
    const b = await makeMan();
    const { match } = await makeMatch(a, b);
    for (const body of ["one", "two", "three"]) await prisma.message.create({ data: { matchId: match.id, senderId: a.id, body } });
    const res = await http().get(`/api/matches/${match.id}/messages`).set(as(b));
    expect(res.body.messages.map((m: { body: string }) => m.body)).toEqual(["one", "two", "three"]);
    expect(res.body.partner.id).toBe(a.id);
  });

  it("hides other people's chats", async () => {
    const a = await makeUser();
    const b = await makeMan();
    const { match } = await makeMatch(a, b);
    const outsider = await makeMan();
    expect((await http().get(`/api/matches/${match.id}/messages`).set(as(outsider))).status).toBe(404);
    expect((await http().get("/api/matches").set(as(outsider))).body).toEqual([]);
  });

  it("returns the live room state over HTTP too", async () => {
    const a = await makeUser();
    await liveSession();
    const res = await http().get("/api/room/state").set(as(a));
    expect(res.body.phase).toBe("OUTSIDE");
  });
});

describe("blocking", () => {
  it("blocks someone I've met, hides our chat, and is listed for undo", async () => {
    const a = await makeUser();
    const b = await makeMan({ firstName: "Ben" });
    const { match } = await makeMatch(a, b);
    expect((await http().post("/api/blocks").set(as(a)).send({ userId: b.id })).status).toBe(200);
    expect((await http().get("/api/matches").set(as(a))).body).toEqual([]);
    expect((await http().get("/api/matches").set(as(b))).body).toEqual([]); // both directions
    expect((await http().get(`/api/matches/${match.id}/messages`).set(as(b))).status).toBe(404);
    const list = await http().get("/api/blocks").set(as(a));
    expect(list.body).toEqual([expect.objectContaining({ id: b.id, firstName: "Ben" })]);
    expect((await http().get("/api/blocks").set(as(b))).body).toEqual([]); // only the blocker sees it
  });

  it("blocking twice is fine", async () => {
    const a = await makeUser();
    const b = await makeMan();
    await makeMatch(a, b);
    await http().post("/api/blocks").set(as(a)).send({ userId: b.id });
    expect((await http().post("/api/blocks").set(as(a)).send({ userId: b.id })).status).toBe(200);
    expect(await prisma.block.count()).toBe(1);
  });

  it("unblocking reopens the chat", async () => {
    const a = await makeUser();
    const b = await makeMan();
    await makeMatch(a, b);
    await http().post("/api/blocks").set(as(a)).send({ userId: b.id });
    await http().delete(`/api/blocks/${b.id}`).set(as(a));
    expect((await http().get("/api/matches").set(as(a))).body).toHaveLength(1);
  });

  it("can't block a stranger or myself", async () => {
    const a = await makeUser();
    const b = await makeMan();
    expect((await http().post("/api/blocks").set(as(a)).send({ userId: b.id })).status).toBe(400);
    expect((await http().post("/api/blocks").set(as(a)).send({ userId: a.id })).status).toBe(400);
  });
});

describe("reporting", () => {
  it("files a report with the round and chat, and also blocks", async () => {
    const a = await makeUser();
    const b = await makeMan();
    const { match, round } = await makeMatch(a, b);
    const res = await http()
      .post("/api/reports")
      .set(as(a))
      .send({ userId: b.id, reason: "HARASSMENT", details: " rude ", roundId: round.id, matchId: match.id });
    expect(res.status).toBe(201);
    const r = await prisma.report.findFirst();
    expect(r).toMatchObject({ reporterId: a.id, reportedId: b.id, reason: "HARASSMENT", details: "rude", roundId: round.id, matchId: match.id, status: "OPEN" });
    expect(await prisma.block.findFirst({ where: { blockerId: a.id, blockedId: b.id } })).toBeTruthy();
  });

  it("drops round or chat links that aren't between the two people", async () => {
    const a = await makeUser();
    const b = await makeMan();
    await makeMatch(a, b);
    const other = await makeMatch(await makeUser(), await makeMan());
    await http().post("/api/reports").set(as(a)).send({ userId: b.id, reason: "SPAM", roundId: other.round.id, matchId: other.match.id });
    const r = await prisma.report.findFirst();
    expect(r).toMatchObject({ roundId: null, matchId: null });
  });

  it("needs a reason, and only for someone I've met", async () => {
    const a = await makeUser();
    const b = await makeMan();
    await makeMatch(a, b);
    expect((await http().post("/api/reports").set(as(a)).send({ userId: b.id })).body.error).toBe("Choose a reason");
    const stranger = await makeMan();
    expect((await http().post("/api/reports").set(as(a)).send({ userId: stranger.id, reason: "SPAM" })).status).toBe(400);
    expect((await http().post("/api/reports").set(as(a)).send({ userId: b.id, reason: "SPAM", details: "x".repeat(1001) })).status).toBe(400);
  });
});
