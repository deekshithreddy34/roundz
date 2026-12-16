import { describe, expect, it } from "vitest";
import { prisma } from "../src/db.js";
import { defaultTheme } from "../src/themes.js";
import { signMediaToken, signSocketToken, signToken } from "../src/auth.js";
import { as, http, liveSession, makeAdmin, makeMan, makeMatch, makeTheme, makeUser } from "./helpers.js";

const { id: _id, ...themeInput } = defaultTheme;

describe("admin access", () => {
  it("is refused to members and signed-out visitors", async () => {
    const u = await makeUser();
    for (const path of ["/api/admin/members", "/api/admin/reports", "/api/admin/stats", "/api/admin/themes", "/api/admin/sessions"]) {
      expect((await http().get(path).set(as(u))).status).toBe(403);
      expect((await http().get(path)).status).toBe(401);
    }
  });
});

describe("reviewing members", () => {
  it("lists members, newest first, filtered by status", async () => {
    const admin = await makeAdmin();
    await makeUser({ status: "PENDING", firstName: "P1" });
    await makeUser({ status: "APPROVED", firstName: "A1" });
    const all = await http().get("/api/admin/members").set(as(admin));
    expect(all.body.length).toBe(3); // includes the admin
    const pending = await http().get("/api/admin/members?status=PENDING").set(as(admin));
    expect(pending.body.map((m: { firstName: string }) => m.firstName)).toEqual(["P1"]);
  });

  it("only shows pending requests that have all 3 photos", async () => {
    const admin = await makeAdmin();
    await makeUser({ status: "PENDING", photos: 2 });
    expect((await http().get("/api/admin/members?status=PENDING").set(as(admin))).body).toEqual([]);
  });

  it("leaves out people who never finished their profile", async () => {
    const admin = await makeAdmin();
    await makeUser({ complete: false, status: "PENDING" });
    expect((await http().get("/api/admin/members").set(as(admin))).body).toHaveLength(1);
  });

  it("shows bio and place on the card", async () => {
    const admin = await makeAdmin();
    await makeUser({ status: "PENDING", bio: "hello", placeKey: "x college", placeName: "X College" });
    const [m] = (await http().get("/api/admin/members?status=PENDING").set(as(admin))).body;
    expect(m).toMatchObject({ bio: "hello", placeKind: "COLLEGE", placeName: "X College" });
  });

  it("approves someone with 3 photos, but not with fewer", async () => {
    const admin = await makeAdmin();
    const ok = await makeUser({ status: "PENDING" });
    const few = await makeUser({ status: "PENDING", photos: 2 });
    expect((await http().patch(`/api/admin/members/${ok.id}`).set(as(admin)).send({ status: "APPROVED" })).status).toBe(200);
    expect((await prisma.user.findUnique({ where: { id: ok.id } }))!.status).toBe("APPROVED");
    expect((await http().patch(`/api/admin/members/${few.id}`).set(as(admin)).send({ status: "APPROVED" })).status).toBe(400);
  });

  it("asks for better photos with a note, with a default note", async () => {
    const admin = await makeAdmin();
    const u = await makeUser({ status: "PENDING" });
    await http().patch(`/api/admin/members/${u.id}`).set(as(admin)).send({ status: "CHANGES_REQUESTED", note: "Face visible please" });
    expect((await prisma.user.findUnique({ where: { id: u.id } }))!.reviewNote).toBe("Face visible please");
    await http().patch(`/api/admin/members/${u.id}`).set(as(admin)).send({ status: "CHANGES_REQUESTED" });
    expect((await prisma.user.findUnique({ where: { id: u.id } }))!.reviewNote).toMatch(/3 clear, recent photos/);
  });

  it("rejects, and refuses an unknown status", async () => {
    const admin = await makeAdmin();
    const u = await makeUser({ status: "PENDING" });
    await http().patch(`/api/admin/members/${u.id}`).set(as(admin)).send({ status: "REJECTED" });
    expect((await prisma.user.findUnique({ where: { id: u.id } }))!.status).toBe("REJECTED");
    expect((await http().patch(`/api/admin/members/${u.id}`).set(as(admin)).send({ status: "BANNED" })).status).toBe(400);
  });

  it("signs a suspended member out everywhere: logins, photo links and the live table", async () => {
    const admin = await makeAdmin();
    const u = await makeUser();
    const media = signMediaToken(u.id);
    const socket = signSocketToken(u.id);
    expect((await http().put("/api/me/bio").set(as(u)).send({ bio: "hello" })).status).toBe(200);
    await http().patch(`/api/admin/members/${u.id}`).set(as(admin)).send({ status: "REJECTED" });
    expect((await http().get("/api/me").set(as(u))).status).toBe(401);
    expect((await http().put("/api/me/bio").set(as(u)).send({ bio: "still here" })).status).toBe(401);
    const photo = await prisma.photo.findFirst({ where: { userId: u.id } });
    expect((await http().get(`/api/photos/${photo!.id}?mt=${media}`)).status).toBe(401);
    expect(socket).toBeTruthy(); // the live table refusing it is covered in live.test.ts
  });

  it("asking for changes doesn't sign anyone out", async () => {
    const admin = await makeAdmin();
    const u = await makeUser();
    await http().patch(`/api/admin/members/${u.id}`).set(as(admin)).send({ status: "CHANGES_REQUESTED" });
    expect((await http().get("/api/me").set(as(u))).status).toBe(200);
  });

  it("counts members by gender and status", async () => {
    const admin = await makeAdmin(); // approved woman
    await makeMan({ status: "PENDING" });
    await makeMan();
    const { body } = await http().get("/api/admin/stats").set(as(admin));
    expect(body.signedUp).toEqual({ MAN: 2, WOMAN: 1, NON_BINARY: 0 });
    expect(body.approved).toEqual({ MAN: 1, WOMAN: 1, NON_BINARY: 0 });
    expect(body.pending).toEqual({ MAN: 1, WOMAN: 0, NON_BINARY: 0 });
  });
});

describe("reports queue", () => {
  async function reported() {
    const admin = await makeAdmin();
    const a = await makeUser({ firstName: "Ana" });
    const b = await makeMan({ firstName: "Ben" });
    const { match, round } = await makeMatch(a, b);
    await prisma.round.update({ where: { id: round.id }, data: { introA: "hello from Ana", introB: "hi from Ben" } });
    await prisma.message.create({ data: { matchId: match.id, senderId: b.id, body: "rude message" } });
    await http().post("/api/reports").set(as(a)).send({ userId: b.id, reason: "HARASSMENT", details: "he was rude", roundId: round.id, matchId: match.id });
    return { admin, a, b };
  }

  it("shows open reports with letters, messages and a repeat count", async () => {
    const { admin, b } = await reported();
    const c = await makeUser();
    await makeMatch(c, b);
    await http().post("/api/reports").set(as(c)).send({ userId: b.id, reason: "SPAM" });
    const { body } = await http().get("/api/admin/reports").set(as(admin));
    expect(body).toHaveLength(2);
    const first = body[0];
    expect(first).toMatchObject({ reason: "HARASSMENT", details: "he was rude", status: "OPEN", timesReported: 2 });
    expect(first.reported).toMatchObject({ id: b.id, firstName: "Ben" });
    expect(first.reported.photos).toHaveLength(3);
    expect(first.intros.map((i: { text: string }) => i.text)).toEqual(["hello from Ana", "hi from Ben"]);
    expect(first.messages.map((m: { body: string }) => m.body)).toEqual(["rude message"]);
    expect((await http().get("/api/admin/reports/count").set(as(admin))).body).toEqual({ open: 2 });
  });

  it("dismisses a report", async () => {
    const { admin } = await reported();
    const [r] = (await http().get("/api/admin/reports").set(as(admin))).body;
    await http().patch(`/api/admin/reports/${r.id}`).set(as(admin)).send({ action: "DISMISS", note: "not enough" });
    expect(await prisma.report.findUnique({ where: { id: r.id } })).toMatchObject({ status: "DISMISSED", adminNote: "not enough" });
    expect((await http().get("/api/admin/reports?status=DISMISSED").set(as(admin))).body).toHaveLength(1);
    expect((await http().get("/api/admin/reports").set(as(admin))).body).toHaveLength(0);
  });

  it("marks a report handled", async () => {
    const { admin } = await reported();
    const [r] = (await http().get("/api/admin/reports").set(as(admin))).body;
    await http().patch(`/api/admin/reports/${r.id}`).set(as(admin)).send({ action: "RESOLVE" });
    expect((await prisma.report.findUnique({ where: { id: r.id } }))!.status).toBe("ACTIONED");
  });

  it("suspends the reported member and closes all their open reports", async () => {
    const { admin, b } = await reported();
    const c = await makeUser();
    await makeMatch(c, b);
    await http().post("/api/reports").set(as(c)).send({ userId: b.id, reason: "SPAM" });
    const [r] = (await http().get("/api/admin/reports").set(as(admin))).body;
    await http().patch(`/api/admin/reports/${r.id}`).set(as(admin)).send({ action: "SUSPEND" });
    expect((await prisma.user.findUnique({ where: { id: b.id } }))!.status).toBe("REJECTED");
    expect(await prisma.report.count({ where: { status: "OPEN" } })).toBe(0);
    // Their old logins stop working at once; even after signing in again they can't use the app.
    expect((await http().get("/api/matches").set(as(b))).status).toBe(401);
    expect((await http().get("/api/matches").set("Authorization", `Bearer ${signToken(b.id, 1)}`)).status).toBe(403);
  });

  it("refuses an unknown action or report", async () => {
    const { admin } = await reported();
    const [r] = (await http().get("/api/admin/reports").set(as(admin))).body;
    expect((await http().patch(`/api/admin/reports/${r.id}`).set(as(admin)).send({ action: "BAN" })).status).toBe(400);
    expect((await http().patch(`/api/admin/reports/nope`).set(as(admin)).send({ action: "DISMISS" })).status).toBe(404);
  });
});

describe("themes and sessions", () => {
  it("creates, lists and edits a theme, and validates it", async () => {
    const admin = await makeAdmin();
    const created = await http().post("/api/admin/themes").set(as(admin)).send({ ...themeInput, name: "Monsoon" });
    expect(created.status).toBe(201);
    expect((await http().get("/api/admin/themes").set(as(admin))).body.map((t: { name: string }) => t.name)).toEqual(["Monsoon"]);
    const edited = await http().put(`/api/admin/themes/${created.body.id}`).set(as(admin)).send({ ...themeInput, name: "Winter" });
    expect(edited.body.name).toBe("Winter");
    const bad = await http().post("/api/admin/themes").set(as(admin)).send({ ...themeInput, tokens: { ...themeInput.tokens, bg: "blue" } });
    expect(bad.status).toBe(400);
    expect(bad.body.error).toMatch(/tokens.bg/);
  });

  it("schedules a session and refuses one that ends before it starts", async () => {
    const admin = await makeAdmin();
    const theme = await makeTheme();
    const start = new Date(Date.now() + 3600_000);
    const ok = await http().post("/api/admin/sessions").set(as(admin)).send({ themeId: theme.id, startsAt: start, endsAt: new Date(start.getTime() + 3600_000) });
    expect(ok.status).toBe(201);
    const bad = await http().post("/api/admin/sessions").set(as(admin)).send({ themeId: theme.id, startsAt: start, endsAt: start });
    expect(bad.status).toBe(400);
    const list = await http().get("/api/admin/sessions").set(as(admin));
    expect(list.body[0].theme.name).toBe("Test theme");
  });

  it("deletes an unused session, but not one that has rounds", async () => {
    const admin = await makeAdmin();
    const theme = await makeTheme();
    const empty = await prisma.session.create({ data: { themeId: theme.id, startsAt: new Date(), endsAt: new Date(Date.now() + 1000) } });
    expect((await http().delete(`/api/admin/sessions/${empty.id}`).set(as(admin))).status).toBe(204);
    const { session } = await makeMatch(await makeUser(), await makeMan());
    expect((await http().delete(`/api/admin/sessions/${session.id}`).set(as(admin))).status).toBe(409);
  });
});

describe("scheduling sessions", () => {
  const HOUR = 3600_000;
  const WEEK = 7 * 24 * HOUR;
  const schedule = (admin: Parameters<typeof as>[0], body: object) => http().post("/api/admin/sessions").set(as(admin)).send(body);

  it("schedules the same evening several weeks in a row", async () => {
    const admin = await makeAdmin();
    const theme = await makeTheme();
    const start = new Date(Date.now() + 2 * HOUR);
    const res = await schedule(admin, { themeId: theme.id, startsAt: start, endsAt: new Date(start.getTime() + HOUR), repeatWeeks: 4 });
    expect(res.status).toBe(201);
    expect(res.body).toHaveLength(4);
    const starts = (await prisma.session.findMany({ orderBy: { startsAt: "asc" } })).map((s) => s.startsAt.getTime());
    expect(starts).toEqual([0, 1, 2, 3].map((w) => start.getTime() + w * WEEK));
  });

  it("refuses times in the past, overlapping sessions, odd lengths and unknown themes", async () => {
    const admin = await makeAdmin();
    const theme = await makeTheme();
    const start = new Date(Date.now() + 2 * HOUR);
    const end = new Date(start.getTime() + HOUR);
    expect((await schedule(admin, { themeId: theme.id, startsAt: start, endsAt: end })).status).toBe(201);

    const past = await schedule(admin, { themeId: theme.id, startsAt: new Date(Date.now() - HOUR), endsAt: new Date() });
    expect(past.body.error).toMatch(/past/);
    const overlap = await schedule(admin, { themeId: theme.id, startsAt: new Date(start.getTime() + 30 * 60_000), endsAt: new Date(end.getTime() + HOUR) });
    expect(overlap.status).toBe(400);
    expect(overlap.body.error).toMatch(/overlaps/);
    const tiny = await schedule(admin, { themeId: theme.id, startsAt: new Date(end.getTime() + HOUR), endsAt: new Date(end.getTime() + HOUR + 60_000) });
    expect(tiny.body.error).toMatch(/at least 10 minutes/);
    const noTheme = await schedule(admin, { themeId: "missing", startsAt: new Date(end.getTime() + HOUR), endsAt: new Date(end.getTime() + 2 * HOUR) });
    expect(noTheme.body.error).toMatch(/theme/);
    // A weekly run that would clash later on is refused as a whole.
    const later = new Date(end.getTime() + 3 * HOUR);
    await prisma.session.create({ data: { themeId: theme.id, startsAt: new Date(later.getTime() + WEEK), endsAt: new Date(later.getTime() + WEEK + HOUR) } });
    const clashLater = await schedule(admin, { themeId: theme.id, startsAt: later, endsAt: new Date(later.getTime() + HOUR), repeatWeeks: 2 });
    expect(clashLater.status).toBe(400);
    expect(clashLater.body.error).toMatch(/week 2/);
    expect(await prisma.session.count()).toBe(2);
  });

  it("lists sessions with their status and number of rounds", async () => {
    const admin = await makeAdmin();
    const theme = await makeTheme();
    await prisma.session.create({ data: { themeId: theme.id, startsAt: new Date(Date.now() - 3 * HOUR), endsAt: new Date(Date.now() - 2 * HOUR) } });
    await prisma.session.create({ data: { themeId: theme.id, startsAt: new Date(Date.now() + HOUR), endsAt: new Date(Date.now() + 2 * HOUR) } });
    const list = (await http().get("/api/admin/sessions").set(as(admin))).body;
    expect(list.map((s: { status: string }) => s.status)).toEqual(["UPCOMING", "ENDED"]);
    expect(list[0].rounds).toBe(0);
  });

  it("moves an upcoming session, and only lengthens or re-themes a live one", async () => {
    const admin = await makeAdmin();
    const theme = await makeTheme();
    const other = await prisma.theme.create({ data: { name: "Other", tokens: theme.tokens as object, art: {}, copy: {} } });
    const upcoming = await prisma.session.create({ data: { themeId: theme.id, startsAt: new Date(Date.now() + HOUR), endsAt: new Date(Date.now() + 2 * HOUR) } });
    const newStart = new Date(Date.now() + 5 * HOUR);
    const moved = await http().patch(`/api/admin/sessions/${upcoming.id}`).set(as(admin)).send({ startsAt: newStart, endsAt: new Date(newStart.getTime() + HOUR), themeId: other.id });
    expect(moved.status).toBe(200);
    expect(new Date(moved.body.startsAt).getTime()).toBe(newStart.getTime());
    expect(moved.body.themeId).toBe(other.id);

    const live = await prisma.session.create({ data: { themeId: theme.id, startsAt: new Date(Date.now() - 10 * 60_000), endsAt: new Date(Date.now() + 20 * 60_000) } });
    const noMove = await http().patch(`/api/admin/sessions/${live.id}`).set(as(admin)).send({ startsAt: new Date(Date.now() + HOUR) });
    expect(noMove.status).toBe(409);
    const longer = await http().patch(`/api/admin/sessions/${live.id}`).set(as(admin)).send({ endsAt: new Date(Date.now() + HOUR) });
    expect(longer.status).toBe(200);

    const ended = await prisma.session.create({ data: { themeId: theme.id, startsAt: new Date(Date.now() - 5 * HOUR), endsAt: new Date(Date.now() - 4 * HOUR) } });
    expect((await http().patch(`/api/admin/sessions/${ended.id}`).set(as(admin)).send({ themeId: other.id })).status).toBe(409);
    expect((await http().patch("/api/admin/sessions/missing").set(as(admin)).send({})).status).toBe(404);
  });

  it("won't move a session on top of another", async () => {
    const admin = await makeAdmin();
    const theme = await makeTheme();
    const a = await prisma.session.create({ data: { themeId: theme.id, startsAt: new Date(Date.now() + HOUR), endsAt: new Date(Date.now() + 2 * HOUR) } });
    await prisma.session.create({ data: { themeId: theme.id, startsAt: new Date(Date.now() + 3 * HOUR), endsAt: new Date(Date.now() + 4 * HOUR) } });
    const res = await http().patch(`/api/admin/sessions/${a.id}`).set(as(admin)).send({ endsAt: new Date(Date.now() + 3.5 * HOUR) });
    expect(res.body.error).toMatch(/overlaps/);
  });

  it("sets an age range, and checks it", async () => {
    const admin = await makeAdmin();
    const theme = await makeTheme();
    const start = new Date(Date.now() + 2 * HOUR);
    const end = new Date(start.getTime() + HOUR);
    const res = await schedule(admin, { themeId: theme.id, startsAt: start, endsAt: end, minAge: 18, maxAge: 25, repeatWeeks: 2 });
    expect(res.status).toBe(201);
    expect(res.body.map((s: { minAge: number; maxAge: number }) => [s.minAge, s.maxAge])).toEqual([[18, 25], [18, 25]]);

    const later = new Date(start.getTime() + 3 * WEEK);
    const later2 = new Date(later.getTime() + HOUR);
    expect((await schedule(admin, { themeId: theme.id, startsAt: later, endsAt: later2, minAge: 30, maxAge: 25 })).body.error).toBe("The youngest age can't be above the oldest");
    expect((await schedule(admin, { themeId: theme.id, startsAt: later, endsAt: later2, minAge: 16 })).body.error).toBe("Ages must be between 18 and 100");

    // Editing: change the range, or open it to everyone.
    const id = res.body[0].id;
    expect((await http().patch(`/api/admin/sessions/${id}`).set(as(admin)).send({ minAge: 25, maxAge: null })).body).toMatchObject({ minAge: 25, maxAge: null });
    expect((await http().patch(`/api/admin/sessions/${id}`).set(as(admin)).send({ minAge: null })).body).toMatchObject({ minAge: null, maxAge: null });
  });

  it("won't change the ages of a live session", async () => {
    const admin = await makeAdmin();
    const s = await liveSession(30, { minAge: 18, maxAge: 25 });
    const res = await http().patch(`/api/admin/sessions/${s.id}`).set(as(admin)).send({ maxAge: 30 });
    expect(res.status).toBe(409);
    expect(res.body.error).toBe("This session is live, so its ages can't change");
  });
});

describe("public pages", () => {
  it("sends the server's clock with the schedule, so the site can correct a wrong device clock", async () => {
    const before = Date.now();
    const { body } = await http().get("/api/sessions/next");
    expect(body.serverNow).toBeGreaterThanOrEqual(before);
    expect(body.serverNow).toBeLessThanOrEqual(Date.now());
  });

  it("shows the next session with its theme, or the default theme", async () => {
    expect((await http().get("/api/sessions/next")).body.session).toBeNull();
    const theme = await makeTheme();
    await prisma.session.create({ data: { themeId: theme.id, startsAt: new Date(Date.now() + 3600_000), endsAt: new Date(Date.now() + 7200_000) } });
    const { body } = await http().get("/api/sessions/next");
    expect(body.session).toBeTruthy();
    expect(body.theme.name).toBe("Test theme");
  });

  it("lists upcoming sessions with their age ranges, soonest first", async () => {
    const theme = await makeTheme();
    const at = (h: number) => new Date(Date.now() + h * 3600_000);
    await prisma.session.create({ data: { themeId: theme.id, startsAt: at(5), endsAt: at(6), minAge: 25, maxAge: 35 } });
    await prisma.session.create({ data: { themeId: theme.id, startsAt: at(1), endsAt: at(2), minAge: 18, maxAge: 25 } });
    const { body } = await http().get("/api/sessions/next");
    expect(body.session).toMatchObject({ minAge: 18, maxAge: 25 });
    expect(body.upcoming.map((s: { minAge: number }) => s.minAge)).toEqual([18, 25]);
  });

  it("previews a theme by id", async () => {
    const theme = await makeTheme();
    expect((await http().get(`/api/themes/${theme.id}`)).body.name).toBe("Test theme");
    expect((await http().get("/api/themes/default")).body.id).toBe("default");
    expect((await http().get("/api/themes/missing")).status).toBe(404);
  });

  it("answers health checks", async () => {
    expect((await http().get("/api/health")).body).toEqual({ ok: true });
  });

  it("lets the apps call the API across origins with a token header", async () => {
    const res = await http().options("/api/me").set("Origin", "capacitor://localhost").set("Access-Control-Request-Method", "GET").set("Access-Control-Request-Headers", "authorization");
    expect(res.headers["access-control-allow-origin"]).toBe("capacitor://localhost");
    expect(res.headers["access-control-allow-headers"]).toMatch(/Authorization/i);
    const evil = await http().options("/api/me").set("Origin", "https://evil.example").set("Access-Control-Request-Method", "GET");
    expect(evil.headers["access-control-allow-origin"]).toBeUndefined();
  });
});
