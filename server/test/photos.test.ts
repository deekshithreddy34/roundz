import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { prisma } from "../src/db.js";
import { signMediaToken, signToken } from "../src/auth.js";
import { as, http, jpeg, liveSession, makeAdmin, makeMan, makeMatch, makeUser } from "./helpers.js";

const upload = async (u: { id: string }, img: Buffer) => http().post("/api/me/photos").set(as(u)).attach("photo", img, "p.jpg");

describe("uploading photos", () => {
  it("stores a 4:5 WebP with metadata removed and lists it", async () => {
    const u = await makeUser({ photos: 0 });
    const res = await upload(u, await jpeg(1200, 900));
    expect(res.status).toBe(201);
    expect(res.body.photos).toHaveLength(1);
    const img = await http().get(res.body.photos[0].url).set(as(u));
    expect(img.status).toBe(200);
    expect(img.headers["content-type"]).toBe("image/webp");
    const meta = await sharp(img.body).metadata();
    expect([meta.width, meta.height]).toEqual([1080, 1350]);
    expect(meta.exif).toBeUndefined();
    expect(img.headers["cache-control"]).toBe("private, no-cache");
  });

  it("refuses photos that are too small", async () => {
    const u = await makeUser({ photos: 0 });
    const res = await upload(u, await jpeg(400, 400));
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/too small/);
  });

  it("refuses files that aren't images", async () => {
    const u = await makeUser({ photos: 0 });
    const res = await upload(u, Buffer.from("not an image at all"));
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/isn't a photo/);
  });

  it("refuses image types that aren't everyday photos (GIF, TIFF, SVG)", async () => {
    const u = await makeUser({ photos: 0 });
    const base = sharp({ create: { width: 1200, height: 1500, channels: 3, background: "#88a" } });
    for (const img of [await base.clone().gif().toBuffer(), await base.clone().tiff().toBuffer()]) {
      const res = await upload(u, img);
      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/isn't a photo/);
    }
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1500"><rect width="100%" height="100%"/></svg>');
    expect((await upload(u, svg)).status).toBe(400);
    expect((await upload(u, await base.clone().png().toBuffer())).status).toBe(201);
    expect((await upload(u, await base.clone().webp().toBuffer())).status).toBe(201);
  });

  it("refuses a missing file", async () => {
    const u = await makeUser({ photos: 0 });
    const res = await http().post("/api/me/photos").set(as(u)).field("x", "y");
    expect(res.status).toBe(400);
  });

  it("allows at most 3 photos", async () => {
    const u = await makeUser({ photos: 0 });
    for (let i = 0; i < 3; i++) expect((await upload(u, await jpeg())).status).toBe(201);
    const res = await upload(u, await jpeg());
    expect(res.status).toBe(400);
    expect(await prisma.photo.count({ where: { userId: u.id } })).toBe(3);
  });

  it("deletes a photo and keeps positions 0,1,2 without gaps", async () => {
    const u = await makeUser({ photos: 0 });
    for (let i = 0; i < 3; i++) await upload(u, await jpeg());
    const [first] = await prisma.photo.findMany({ where: { userId: u.id }, orderBy: { position: "asc" } });
    const res = await http().delete(`/api/me/photos/${first!.id}`).set(as(u));
    expect(res.body.photos).toHaveLength(2);
    const positions = (await prisma.photo.findMany({ where: { userId: u.id }, orderBy: { position: "asc" } })).map((p) => p.position);
    expect(positions).toEqual([0, 1]);
  });

  it("can't delete someone else's photo", async () => {
    const a = await makeUser();
    const b = await makeUser();
    const theirs = await prisma.photo.findFirst({ where: { userId: b.id } });
    expect((await http().delete(`/api/me/photos/${theirs!.id}`).set(as(a))).status).toBe(400);
    expect(await prisma.photo.count({ where: { userId: b.id } })).toBe(3);
  });

  it("reorders photos, and refuses an out-of-date list", async () => {
    const u = await makeUser();
    const ids = (await prisma.photo.findMany({ where: { userId: u.id }, orderBy: { position: "asc" } })).map((p) => p.id);
    const res = await http().put("/api/me/photos/order").set(as(u)).send({ ids: [ids[2], ids[0], ids[1]] });
    expect(res.body.photos.map((p: { id: string }) => p.id)).toEqual([ids[2], ids[0], ids[1]]);
    expect((await http().put("/api/me/photos/order").set(as(u)).send({ ids: [ids[0]] })).status).toBe(400);
  });
});

describe("resubmitting after a request for better photos", () => {
  it("goes back to review once there are 3 photos", async () => {
    const u = await makeUser({ status: "CHANGES_REQUESTED" });
    expect((await http().post("/api/me/resubmit").set(as(u)).send({})).status).toBe(200);
    expect((await prisma.user.findUnique({ where: { id: u.id } }))!.status).toBe("PENDING");
  });

  it("needs 3 photos and a pending change request", async () => {
    const few = await makeUser({ status: "CHANGES_REQUESTED", photos: 2 });
    expect((await http().post("/api/me/resubmit").set(as(few)).send({})).status).toBe(400);
    const approved = await makeUser();
    expect((await http().post("/api/me/resubmit").set(as(approved)).send({})).status).toBe(400);
  });
});

describe("who can see photos", () => {
  async function photoOf(owner: { id: string }) {
    const u = await makeUser({ photos: 0, gender: "MAN", interestedIn: "WOMEN" });
    void u;
    const res = await upload(owner, await jpeg());
    return res.body.photos.at(-1).url as string;
  }

  it("the owner and admins can", async () => {
    const owner = await makeUser({ photos: 0 });
    const url = await photoOf(owner);
    expect((await http().get(url).set(as(owner))).status).toBe(200);
    expect((await http().get(url).set(as(await makeAdmin()))).status).toBe(200);
  });

  it("a stranger can't, and it looks like the photo doesn't exist", async () => {
    const owner = await makeUser({ photos: 0 });
    const url = await photoOf(owner);
    expect((await http().get(url).set(as(await makeMan()))).status).toBe(404);
    expect((await http().get(url)).status).toBe(401);
  });

  it("a current round partner can, but not after the round", async () => {
    const owner = await makeUser({ photos: 0 });
    const partner = await makeMan();
    const url = await photoOf(owner);
    const s = await liveSession();
    const round = await prisma.round.create({ data: { sessionId: s.id, roomId: "1", userAId: owner.id, userBId: partner.id, introEndsAt: new Date(Date.now() + 60_000) } });
    expect((await http().get(url).set(as(partner))).status).toBe(200);
    await prisma.round.update({ where: { id: round.id }, data: { stage: "DONE", outcome: "NO_MATCH" } });
    expect((await http().get(url).set(as(partner))).status).toBe(404);
  });

  it("a match can, until one of them blocks", async () => {
    const owner = await makeUser({ photos: 0 });
    const match = await makeMan();
    const url = await photoOf(owner);
    await makeMatch(owner, match);
    expect((await http().get(url).set(as(match))).status).toBe(200);
    await prisma.block.create({ data: { blockerId: owner.id, blockedId: match.id } });
    expect((await http().get(url).set(as(match))).status).toBe(404);
  });

  it("the apps can open photos with a photo-only token in the link", async () => {
    const owner = await makeUser({ photos: 0 });
    const url = await photoOf(owner);
    expect((await http().get(`${url}?mt=${signMediaToken(owner.id)}`)).status).toBe(200);
    expect((await http().get(`${url}?mt=${signToken(owner.id)}`)).status).toBe(401); // a login token is not a photo token
    expect((await http().get(`${url}?mt=junk`)).status).toBe(401);
    const stranger = await makeMan();
    expect((await http().get(`${url}?mt=${signMediaToken(stranger.id)}`)).status).toBe(404);
  });
});
