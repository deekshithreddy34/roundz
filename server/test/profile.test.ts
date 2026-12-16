import { describe, expect, it } from "vitest";
import { prisma } from "../src/db.js";
import { as, http, makeAdmin, makeUser } from "./helpers.js";

let seq = 0;
/** A valid profile with a fresh username each time, so tests don't clash. */
const profileFor = () => ({ firstName: "Meera", username: `meera_${Date.now() % 100000}_${++seq}`, birthDate: "2000-05-20", gender: "WOMAN", interestedIn: "MEN" });
const profile = profileFor();

/** A date of birth exactly `years` years before today, plus or minus some days. */
function yearsAgo(years: number, days = 0) {
  const d = new Date();
  d.setUTCFullYear(d.getUTCFullYear() - years);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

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
  it("saves name, @username, date of birth, gender, who they want to meet and bio", async () => {
    const u = await makeUser({ complete: false, status: "PENDING", photos: 0 });
    const p = profileFor();
    const res = await http().put("/api/me/profile").set(as(u)).send({ ...p, username: `  @${p.username.toUpperCase()} `, bio: "  Loves maps  " });
    expect(res.status).toBe(200);
    const saved = await prisma.user.findUnique({ where: { id: u.id } });
    expect(saved).toMatchObject({ firstName: "Meera", username: p.username, gender: "WOMAN", interestedIn: "MEN", bio: "Loves maps" });
    expect(saved?.birthDate?.toISOString().slice(0, 10)).toBe("2000-05-20");
    expect(saved?.adultConfirmedAt).toBeTruthy();
    const me = (await http().get("/api/me").set(as(u))).body;
    expect(me).toMatchObject({ username: p.username, birthDate: "2000-05-20", profileComplete: true });
    expect(me.age).toBeGreaterThanOrEqual(26);
  });

  it("asks older profiles without a username or date of birth to finish them", async () => {
    const u = await makeUser();
    await prisma.user.update({ where: { id: u.id }, data: { username: null, birthDate: null } });
    expect((await http().get("/api/me").set(as(u))).body.profileComplete).toBe(false);
  });

  it("refuses a username someone else has, whatever the capitals", async () => {
    const taken = await makeUser({ username: "uppi__" });
    const u = await makeUser({ complete: false });
    const res = await http().put("/api/me/profile").set(as(u)).send({ ...profileFor(), username: "@Uppi__" });
    expect(res.status).toBe(409);
    expect(res.body.error).toBe("That username is taken");
    // Keeping your own is fine.
    expect((await http().put("/api/me/profile").set(as(taken)).send({ ...profileFor(), username: "uppi__" })).status).toBe(200);
  });

  it("checks a username while it's typed", async () => {
    await makeUser({ username: "already.here" });
    const u = await makeUser({ complete: false });
    const check = async (name: string) => (await http().get("/api/me/username-check").query({ name }).set(as(u))).body;
    expect(await check("@Already.Here")).toEqual({ username: "already.here", available: false, error: "That username is taken" });
    expect(await check("free_name_" + seq)).toMatchObject({ available: true, error: null });
    expect(await check("a")).toMatchObject({ available: false, error: "Usernames need at least 3 characters" });
  });

  it("allows 18 today but not 18 tomorrow", async () => {
    const u = await makeUser({ complete: false });
    const young = await http().put("/api/me/profile").set(as(u)).send({ ...profileFor(), birthDate: yearsAgo(18, 1) });
    expect(young.status).toBe(400);
    expect(young.body.error).toBe("You must be 18 or older to join");
    expect((await http().put("/api/me/profile").set(as(u)).send({ ...profileFor(), birthDate: yearsAgo(18) })).status).toBe(200);
  });

  it.each([
    [{ ...profile, firstName: " " }, "Enter your first name"],
    [{ ...profile, gender: "X" }, "Choose your gender"],
    [{ ...profile, interestedIn: undefined }, "Choose who you'd like to meet"],
    [{ ...profile, username: undefined }, "Choose a username"],
    [{ ...profile, username: "no spaces" }, "Use only letters, numbers, full stops and underscores"],
    [{ ...profile, username: "admin" }, "That username isn't available"],
    [{ ...profile, birthDate: undefined }, "Enter your date of birth"],
    [{ ...profile, birthDate: "2001-02-30" }, "Enter a real date of birth"],
    [{ ...profile, birthDate: "2999-01-01" }, "Date of birth can't be in the future"],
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
    await http().put("/api/me/profile").set(as(u)).send(profileFor());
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
  it("keeps a saved location only to about 1 km (2 decimal places)", async () => {
    const u = await makeUser();
    expect((await http().put("/api/me/location").set(as(u)).send({ lat: 17.447312, lng: 78.382149 })).status).toBe(200);
    expect(await prisma.user.findUnique({ where: { id: u.id } })).toMatchObject({ lat: 17.45, lng: 78.38 });
  });

  it("limits how often a location can be saved, so it can't be used to probe a partner's distance", async () => {
    const u = await makeUser();
    for (let i = 0; i < 10; i++) {
      expect((await http().put("/api/me/location").set(as(u)).send({ lat: 12.9 + i / 100, lng: 77.5 })).status).toBe(200);
    }
    expect((await http().put("/api/me/location").set(as(u)).send({ lat: 13.5, lng: 77.5 })).status).toBe(429);
    expect(await prisma.user.findUnique({ where: { id: u.id } })).toMatchObject({ lat: 12.99 });
  });

  it("saves the location with a date, and removes it", async () => {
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
