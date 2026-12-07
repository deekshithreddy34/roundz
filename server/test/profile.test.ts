import { describe, expect, it } from "vitest";
import { prisma } from "../src/db.js";
import { as, http, makeAdmin, makeUser } from "./helpers.js";

const profile = { firstName: "Meera", gender: "WOMAN", interestedIn: "MEN", confirmAdult: true };

describe("/me", () => {
  it("returns my profile, photos and status, without coordinates", async () => {
    const u = await makeUser({ bio: "hi", lat: 12.9, lng: 77.5, placeKey: "x college", placeName: "X College" });
    await prisma.user.update({ where: { id: u.id }, data: { locationAt: new Date() } });
    const { body } = await http().get("/api/me").set(as(u));
    expect(body).toMatchObject({ id: u.id, bio: "hi", status: "APPROVED", profileComplete: true, isAdmin: false });
    expect(body.photos).toHaveLength(3);
    expect(body.photos[0].url).toMatch(/^\/api\/photos\//);
    expect(body.place).toEqual({ kind: "COLLEGE", name: "X College" });
    expect(body.locationAt).toBeTruthy();
    expect(body.lat).toBeUndefined();
    expect(body.lng).toBeUndefined();
  });

  it("tells admins they're admins", async () => {
    const a = await makeAdmin();
    expect((await http().get("/api/me").set(as(a))).body.isAdmin).toBe(true);
  });

  it("shows the review note only while changes are requested", async () => {
    const u = await makeUser({ status: "CHANGES_REQUESTED" });
    await prisma.user.update({ where: { id: u.id }, data: { reviewNote: "Clearer photos please" } });
    expect((await http().get("/api/me").set(as(u))).body.reviewNote).toBe("Clearer photos please");
  });
});

describe("finishing a profile", () => {
  it("saves name, gender, who they want to meet, bio, and the 18+ confirmation", async () => {
    const u = await makeUser({ complete: false, status: "PENDING", photos: 0 });
    const res = await http().put("/api/me/profile").set(as(u)).send({ ...profile, bio: "  Loves maps  " });
    expect(res.status).toBe(200);
    const saved = await prisma.user.findUnique({ where: { id: u.id } });
    expect(saved).toMatchObject({ firstName: "Meera", gender: "WOMAN", interestedIn: "MEN", bio: "Loves maps" });
    expect(saved?.adultConfirmedAt).toBeTruthy();
  });

  it.each([
    [{ ...profile, firstName: " " }, "Enter your first name"],
    [{ ...profile, gender: "X" }, "Choose your gender"],
    [{ ...profile, interestedIn: undefined }, "Choose who you'd like to meet"],
    [{ ...profile, confirmAdult: false }, "You must be 18 or older"],
    [{ ...profile, bio: "x".repeat(301) }, "Keep your bio under 300 characters"],
  ])("refuses invalid input (%#)", async (body, error) => {
    const u = await makeUser({ complete: false });
    const res = await http().put("/api/me/profile").set(as(u)).send(body);
    expect(res.status).toBe(400);
    expect(res.body.error).toBe(error);
  });

  it("keeps the first 18+ confirmation date", async () => {
    const u = await makeUser();
    const before = (await prisma.user.findUnique({ where: { id: u.id } }))!.adultConfirmedAt;
    await http().put("/api/me/profile").set(as(u)).send(profile);
    expect((await prisma.user.findUnique({ where: { id: u.id } }))!.adultConfirmedAt).toEqual(before);
  });
});

describe("bio", () => {
  it("saves, trims and clears", async () => {
    const u = await makeUser();
    await http().put("/api/me/bio").set(as(u)).send({ bio: "  Coffee snob  " });
    expect((await prisma.user.findUnique({ where: { id: u.id } }))!.bio).toBe("Coffee snob");
    await http().put("/api/me/bio").set(as(u)).send({ bio: "" });
    expect((await prisma.user.findUnique({ where: { id: u.id } }))!.bio).toBeNull();
  });

  it("refuses more than 300 characters", async () => {
    const u = await makeUser();
    const res = await http().put("/api/me/bio").set(as(u)).send({ bio: "x".repeat(301) });
    expect(res.status).toBe(400);
  });
});

describe("where you spend your days", () => {
  it("saves a place, tidying spaces, and removes it", async () => {
    const u = await makeUser();
    await http().put("/api/me/place").set(as(u)).send({ kind: "WORK", name: "  Acme   Labs " });
    let saved = await prisma.user.findUnique({ where: { id: u.id } });
    expect(saved).toMatchObject({ placeKind: "WORK", placeName: "Acme Labs", placeKey: "acme labs" });
    await http().put("/api/me/place").set(as(u)).send({ kind: null });
    saved = await prisma.user.findUnique({ where: { id: u.id } });
    expect(saved).toMatchObject({ placeKind: null, placeName: null, placeKey: null });
  });

  it("reuses the first member's spelling of the same place", async () => {
    const a = await makeUser();
    const b = await makeUser();
    await http().put("/api/me/place").set(as(a)).send({ kind: "COLLEGE", name: "St. Xavier's College" });
    await http().put("/api/me/place").set(as(b)).send({ kind: "COLLEGE", name: "st. xavier's   college" });
    expect((await prisma.user.findUnique({ where: { id: b.id } }))!.placeName).toBe("St. Xavier's College");
  });

  it("refuses a too-short name or an unknown kind", async () => {
    const u = await makeUser();
    expect((await http().put("/api/me/place").set(as(u)).send({ kind: "WORK", name: "x" })).status).toBe(400);
    expect((await http().put("/api/me/place").set(as(u)).send({ kind: "GYM", name: "Big Gym" })).status).toBe(400);
  });

  it("suggests names approved members already use, most popular first", async () => {
    const a = await makeUser();
    const b = await makeUser();
    const c = await makeUser();
    const pending = await makeUser({ status: "PENDING" });
    await http().put("/api/me/place").set(as(a)).send({ kind: "COLLEGE", name: "Christ University" });
    await http().put("/api/me/place").set(as(b)).send({ kind: "COLLEGE", name: "Christ University" });
    await http().put("/api/me/place").set(as(c)).send({ kind: "COLLEGE", name: "Christ College" });
    await http().put("/api/me/place").set(as(pending)).send({ kind: "COLLEGE", name: "Christ Secret School" });
    const res = await http().get("/api/places?kind=COLLEGE&q=chr").set(as(a));
    expect(res.body).toEqual(["Christ University", "Christ College"]);
    expect((await http().get("/api/places?kind=WORK&q=chr").set(as(a))).body).toEqual([]);
    expect((await http().get("/api/places?kind=COLLEGE&q=c").set(as(a))).body).toEqual([]);
  });
});

describe("location", () => {
  it("saves the exact location with a date, and removes it", async () => {
    const u = await makeUser();
    expect((await http().put("/api/me/location").set(as(u)).send({ lat: 12.97, lng: 77.59 })).status).toBe(200);
    let saved = await prisma.user.findUnique({ where: { id: u.id } });
    expect(saved).toMatchObject({ lat: 12.97, lng: 77.59 });
    expect(saved!.locationAt).toBeTruthy();
    await http().delete("/api/me/location").set(as(u));
    saved = await prisma.user.findUnique({ where: { id: u.id } });
    expect(saved).toMatchObject({ lat: null, lng: null, locationAt: null });
  });

  it.each([{ lat: 91, lng: 0 }, { lat: 0, lng: 181 }, { lat: "12", lng: 77 }, {}])("refuses impossible coordinates %o", async (body) => {
    const u = await makeUser();
    expect((await http().put("/api/me/location").set(as(u)).send(body)).status).toBe(400);
  });
});

describe("requests must be JSON", () => {
  it("refuses form posts, so other sites can't post with the cookie", async () => {
    const u = await makeUser();
    const res = await http().put("/api/me/bio").set(as(u)).type("form").send("bio=hi");
    expect(res.status).toBe(415);
  });
});
