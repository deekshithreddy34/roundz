import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { prisma } from "../src/db.js";
import { as, http, jpeg, makeMan, makeMatch, makeUser } from "./helpers.js";

describe("deleting an account", () => {
  it("needs DELETE typed to confirm", async () => {
    const u = await makeUser();
    const res = await http().delete("/api/me").set(as(u)).send({ confirm: "delete" });
    expect(res.status).toBe(400);
    expect(await prisma.user.count()).toBe(1);
  });

  it("removes the member, photos (files too), matches, messages, rounds, blocks and reports", async () => {
    const me = await makeUser({ photos: 0 });
    const up = await http().post("/api/me/photos").set(as(me)).attach("photo", await jpeg(), "p.jpg");
    const key = (await prisma.photo.findFirst({ where: { userId: me.id } }))!.key;
    const file = fileURLToPath(new URL(`../uploads/${key}`, import.meta.url));
    expect(up.status).toBe(201);
    expect(existsSync(file)).toBe(true);

    const other = await makeMan();
    const third = await makeMan();
    const { match } = await makeMatch(me, other);
    await prisma.message.create({ data: { matchId: match.id, senderId: other.id, body: "hi" } });
    await prisma.message.create({ data: { matchId: match.id, senderId: me.id, body: "hey" } });
    await prisma.block.create({ data: { blockerId: me.id, blockedId: third.id } });
    await prisma.report.create({ data: { reporterId: third.id, reportedId: me.id, reason: "SPAM" } });
    const keep = await makeMatch(other, third); // someone else's match stays

    const res = await http().delete("/api/me").set(as(me)).send({ confirm: "DELETE" });
    expect(res.status).toBe(200);
    expect(await prisma.user.findUnique({ where: { id: me.id } })).toBeNull();
    expect(await prisma.photo.count({ where: { userId: me.id } })).toBe(0);
    expect(existsSync(file)).toBe(false);
    expect(await prisma.match.findUnique({ where: { id: match.id } })).toBeNull();
    expect(await prisma.message.count({ where: { matchId: match.id } })).toBe(0);
    expect(await prisma.round.count({ where: { OR: [{ userAId: me.id }, { userBId: me.id }] } })).toBe(0);
    expect(await prisma.block.count()).toBe(0);
    expect(await prisma.report.count()).toBe(0);
    expect(await prisma.match.findUnique({ where: { id: keep.match.id } })).toBeTruthy();
    expect(await prisma.user.count({ where: { id: { in: [other.id, third.id] } } })).toBe(2);
  });

  it("a suspended member can't come back by deleting their account and signing up again", async () => {
    const login = async () => (await http().post("/api/auth/dev").send({ email: "gone@test.local", app: true })).body.token as string;
    const first = await login();
    const me = await prisma.user.findUniqueOrThrow({ where: { email: "gone@test.local" } });
    await prisma.user.update({ where: { id: me.id }, data: { status: "REJECTED" } });
    await http().delete("/api/me").set("Authorization", `Bearer ${first}`).send({ confirm: "DELETE" });
    expect(await prisma.user.count({ where: { email: "gone@test.local" } })).toBe(0);
    const stored = await prisma.suspendedIdentity.findMany();
    expect(stored.length).toBeGreaterThan(0);
    expect(JSON.stringify(stored)).not.toContain("gone@test.local"); // only fingerprints are kept

    await login();
    expect((await prisma.user.findUniqueOrThrow({ where: { email: "gone@test.local" } })).status).toBe("REJECTED");
    expect(await prisma.suspendedIdentity.count()).toBe(0);
  });

  it("anyone else who deletes their account leaves nothing behind and can rejoin", async () => {
    const t = (await http().post("/api/auth/dev").send({ email: "back@test.local", app: true })).body.token;
    await http().delete("/api/me").set("Authorization", `Bearer ${t}`).send({ confirm: "DELETE" });
    expect(await prisma.suspendedIdentity.count()).toBe(0);
    await http().post("/api/auth/dev").send({ email: "back@test.local", app: true });
    expect((await prisma.user.findUniqueOrThrow({ where: { email: "back@test.local" } })).status).not.toBe("REJECTED");
  });

  it("signs the person out afterwards", async () => {
    const me = await makeUser();
    await http().delete("/api/me").set(as(me)).send({ confirm: "DELETE" });
    expect((await http().get("/api/me").set(as(me))).status).toBe(401);
  });
});
