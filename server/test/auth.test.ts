import { afterEach, describe, expect, it, vi } from "vitest";
import jwt from "jsonwebtoken";
import { appleVerifier, googleVerifier } from "../src/routes/auth.js";
import { redis } from "../src/redis.js";
import { prisma } from "../src/db.js";
import { signMediaToken, signSocketToken, verifyToken } from "../src/auth.js";
import { as, cookieFor, http, makeUser } from "./helpers.js";

const googlePayload = (o: Record<string, unknown> = {}) => ({
  sub: "google-123", email: "Asha@Gmail.com", email_verified: true, given_name: "Asha", picture: "https://x/p.jpg", ...o,
});

afterEach(() => vi.restoreAllMocks());

describe("Google sign-in", () => {
  it("creates the member and sets the login cookie on the website", async () => {
    vi.spyOn(googleVerifier, "verify").mockResolvedValue(googlePayload() as never);
    const res = await http().post("/api/auth/google").send({ credential: "google-id-token" });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
    expect(res.headers["set-cookie"]?.[0]).toMatch(/rz_session=.+HttpOnly/);
    const u = await prisma.user.findUnique({ where: { googleId: "google-123" } });
    expect(u?.email).toBe("asha@gmail.com");
    expect(u?.firstName).toBe("Asha");
    expect(u?.status).toBe("PENDING");
  });

  it("returns a token (no cookie) for the apps", async () => {
    vi.spyOn(googleVerifier, "verify").mockResolvedValue(googlePayload() as never);
    const res = await http().post("/api/auth/google").send({ credential: "google-id-token", app: true });
    expect(res.status).toBe(200);
    expect(res.headers["set-cookie"]).toBeUndefined();
    expect(verifyToken(res.body.token)).toBeTruthy();
    expect(res.headers["cache-control"]).toBe("no-store");
  });

  it("accepts the web and the app client IDs as audience", async () => {
    const spy = vi.spyOn(googleVerifier, "verify").mockResolvedValue(googlePayload() as never);
    await http().post("/api/auth/google").send({ credential: "google-id-token" });
    expect(spy.mock.calls[0]![1]).toEqual(["web-client.apps.googleusercontent.com", "android-client.apps.googleusercontent.com"]);
  });

  it("signs in the same member again, updating email and picture", async () => {
    vi.spyOn(googleVerifier, "verify").mockResolvedValue(googlePayload() as never);
    await http().post("/api/auth/google").send({ credential: "google-id-token" });
    vi.spyOn(googleVerifier, "verify").mockResolvedValue(googlePayload({ email: "new@gmail.com", picture: "https://x/2.jpg" }) as never);
    await http().post("/api/auth/google").send({ credential: "google-id-token" });
    expect(await prisma.user.count()).toBe(1);
    expect((await prisma.user.findFirst())?.email).toBe("new@gmail.com");
  });

  it("refuses a bad Google token", async () => {
    vi.spyOn(googleVerifier, "verify").mockRejectedValue(new Error("bad"));
    const res = await http().post("/api/auth/google").send({ credential: "google-id-token" });
    expect(res.status).toBe(401);
    expect(res.body.error).toBe("Google sign-in failed");
  });

  it("refuses an unverified email", async () => {
    vi.spyOn(googleVerifier, "verify").mockResolvedValue(googlePayload({ email_verified: false }) as never);
    const res = await http().post("/api/auth/google").send({ credential: "google-id-token" });
    expect(res.status).toBe(401);
  });

  it("refuses a missing credential", async () => {
    const res = await http().post("/api/auth/google").send({});
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Missing Google credential");
  });
});

describe("Apple sign-in", () => {
  it("creates the member with the name Apple shares the first time", async () => {
    vi.spyOn(appleVerifier, "verify").mockResolvedValue({ sub: "apple-1", email: "x@privaterelay.appleid.com" } as never);
    const res = await http().post("/api/auth/apple").send({ identityToken: "apple-token-123", firstName: "Ravi", app: true });
    expect(res.status).toBe(200);
    expect(verifyToken(res.body.token)).toBeTruthy();
    const u = await prisma.user.findFirst({ where: { appleId: "apple-1" } });
    expect(u?.firstName).toBe("Ravi");
    expect(u?.googleId).toBeNull();
  });

  it("signs the same Apple account in again without an email", async () => {
    vi.spyOn(appleVerifier, "verify").mockResolvedValue({ sub: "apple-1", email: "x@privaterelay.appleid.com" } as never);
    await http().post("/api/auth/apple").send({ identityToken: "apple-token-123", app: true });
    vi.spyOn(appleVerifier, "verify").mockResolvedValue({ sub: "apple-1" } as never);
    const res = await http().post("/api/auth/apple").send({ identityToken: "apple-token-123", app: true });
    expect(res.status).toBe(200);
    expect(await prisma.user.count()).toBe(1);
  });

  it("asks to re-share when Apple sends no email for a new account", async () => {
    vi.spyOn(appleVerifier, "verify").mockResolvedValue({ sub: "apple-2" } as never);
    const res = await http().post("/api/auth/apple").send({ identityToken: "apple-token-123" });
    expect(res.status).toBe(400);
  });

  it("won't create a second account for an email that already exists", async () => {
    await makeUser({ email: "taken@gmail.com" });
    vi.spyOn(appleVerifier, "verify").mockResolvedValue({ sub: "apple-3", email: "taken@gmail.com" } as never);
    const res = await http().post("/api/auth/apple").send({ identityToken: "apple-token-123" });
    expect(res.status).toBe(409);
  });

  it("refuses a bad Apple token", async () => {
    vi.spyOn(appleVerifier, "verify").mockRejectedValue(new Error("bad"));
    expect((await http().post("/api/auth/apple").send({ identityToken: "apple-token-123" })).status).toBe(401);
  });
});

describe("staying signed in", () => {
  it("works with the cookie (website)", async () => {
    const u = await makeUser();
    const res = await http().get("/api/me").set("Cookie", cookieFor(u));
    expect(res.status).toBe(200);
    expect(res.body.id).toBe(u.id);
  });

  it("works with a Bearer token (apps)", async () => {
    const u = await makeUser();
    const res = await http().get("/api/me").set(as(u));
    expect(res.status).toBe(200);
    expect(res.body.email).toBe(u.email);
  });

  it("refuses no token, a bad token, and a photo-only token", async () => {
    const u = await makeUser();
    expect((await http().get("/api/me")).status).toBe(401);
    expect((await http().get("/api/me").set("Authorization", "Bearer junk")).status).toBe(401);
    expect((await http().get("/api/me").set("Authorization", `Bearer ${signMediaToken(u.id)}`)).status).toBe(401);
    expect((await http().get("/api/me").set("Authorization", `Bearer ${signSocketToken(u.id)}`)).status).toBe(401);
  });

  it("clears a cookie for a deleted member", async () => {
    const u = await makeUser();
    await prisma.user.delete({ where: { id: u.id } });
    const res = await http().get("/api/me").set("Cookie", cookieFor(u));
    expect(res.status).toBe(401);
    expect(res.headers["set-cookie"]?.[0]).toMatch(/rz_session=;/);
  });

  it("hands out short-lived socket and photo tokens", async () => {
    const u = await makeUser();
    const s = await http().get("/api/auth/socket-token").set(as(u));
    expect(verifyToken(s.body.token, ["socket"])).toBe(u.id);
    const m = await http().get("/api/auth/media-token").set(as(u));
    expect(verifyToken(m.body.token, ["media"])).toBe(u.id);
  });

  it("signs out by clearing the cookie", async () => {
    const res = await http().post("/api/auth/logout").send({});
    expect(res.status).toBe(200);
    expect(res.headers["set-cookie"]?.[0]).toMatch(/rz_session=;/);
  });

  it("signing out ends that login for good, but not the member's other devices", async () => {
    const phone = (await http().post("/api/auth/dev").send({ email: "two@test.local", app: true })).body.token;
    const laptop = (await http().post("/api/auth/dev").send({ email: "two@test.local", app: true })).body.token;
    expect((await http().post("/api/auth/logout").set("Authorization", `Bearer ${phone}`).send({})).status).toBe(200);
    expect((await http().get("/api/me").set("Authorization", `Bearer ${phone}`)).status).toBe(401);
    expect((await http().get("/api/me").set("Authorization", `Bearer ${laptop}`)).status).toBe(200);
  });

  it("a copied website cookie stops working once that browser signs out", async () => {
    const login = await http().post("/api/auth/dev").send({ email: "web@test.local" });
    const cookie = login.headers["set-cookie"]![0].split(";")[0];
    expect((await http().get("/api/me").set("Cookie", cookie)).status).toBe(200);
    await http().post("/api/auth/logout").set("Cookie", cookie).send({});
    expect((await http().get("/api/me").set("Cookie", cookie)).status).toBe(401);
  });

  it("keeps members signed in with tokens issued before this change", async () => {
    const u = await makeUser();
    const old = jwt.sign({ sub: u.id }, process.env.JWT_SECRET!, { expiresIn: "30d" });
    expect((await http().get("/api/me").set("Authorization", `Bearer ${old}`)).status).toBe(200);
    // Such a token has no id of its own, so signing it out signs that member out everywhere.
    await http().post("/api/auth/logout").set("Authorization", `Bearer ${old}`).send({});
    expect((await http().get("/api/me").set("Authorization", `Bearer ${old}`)).status).toBe(401);
  });
});

describe("local test sign-in", () => {
  it("signs in by email when DEV_LOGIN is on", async () => {
    const res = await http().post("/api/auth/dev").send({ email: "Dev@Test.local", app: true });
    expect(res.status).toBe(200);
    expect((await prisma.user.findFirst())?.email).toBe("dev@test.local");
  });

  it("is switched off in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const res = await http().post("/api/auth/dev").send({ email: "a@b.c" });
    vi.unstubAllEnvs();
    expect(res.status).toBe(404);
  });
});

describe("limits for each member", () => {
  it("stops a script hammering username lookups, but not the person next to them", async () => {
    const a = await makeUser();
    const b = await makeUser();
    for (let i = 0; i < 60; i++) expect((await http().get(`/api/me/username-check?name=name${i}`).set(as(a))).status).toBe(200);
    const blocked = await http().get("/api/me/username-check?name=another").set(as(a));
    expect(blocked.status).toBe(429);
    expect((await http().get("/api/me/username-check?name=another").set(as(b))).status).toBe(200);
  });

  it("keeps counts in Redis, so a restart doesn't reset them", async () => {
    const a = await makeUser();
    await http().get("/api/me/username-check?name=someone").set(as(a));
    expect(await redis.get(`limit:usernameCheck:${a.id}`)).toBe("1");
  });
});

describe("sign-in limit on shared Wi-Fi", () => {
  const from = (ip: string) => ({ post: (body: object) => http().post("/api/auth/google").set("X-Forwarded-For", ip).send(body) });

  it("lets a whole class on one Wi-Fi sign in, because good sign-ins don't count", async () => {
    const wifi = from("203.0.113.10");
    for (let i = 0; i < 60; i++) {
      vi.spyOn(googleVerifier, "verify").mockResolvedValueOnce(googlePayload({ sub: `student-${i}`, email: `student${i}@college.edu` }) as never);
      expect((await wifi.post({ credential: "google-id-token" })).status).toBe(200);
    }
    expect(await prisma.user.count()).toBe(60);
  });

  it("still blocks an address that keeps sending bad tokens, and says why", async () => {
    vi.spyOn(googleVerifier, "verify").mockRejectedValue(new Error("bad token"));
    const attacker = from("203.0.113.66");
    for (let i = 0; i < 50; i++) expect((await attacker.post({ credential: "forged-token" })).status).toBe(401);
    const blocked = await attacker.post({ credential: "forged-token" });
    expect(blocked.status).toBe(429);
    expect(blocked.body.error).toMatch(/Too many sign-in attempts/);

    // Someone on a different network isn't affected.
    vi.spyOn(googleVerifier, "verify").mockResolvedValue(googlePayload() as never);
    expect((await from("198.51.100.7").post({ credential: "google-id-token" })).status).toBe(200);
  });

  it("gives people who reach the API through the same Vercel address their own counts", async () => {
    vi.spyOn(googleVerifier, "verify").mockRejectedValue(new Error("bad token"));
    // Website traffic: X-Forwarded-For is "<visitor>, <Vercel>", and the server sees the Vercel address.
    const viaVercel = (visitor: string) => ({ post: (body: object) => http().post("/api/auth/google").set("X-Forwarded-For", `${visitor}, 76.76.21.9`).send(body) });
    for (let i = 0; i < 50; i++) await viaVercel("203.0.113.66").post({ credential: "forged-token" });
    expect((await viaVercel("203.0.113.66").post({ credential: "forged-token" })).status).toBe(429);
    vi.spyOn(googleVerifier, "verify").mockResolvedValue(googlePayload() as never);
    expect((await viaVercel("198.51.100.7").post({ credential: "google-id-token" })).status).toBe(200);
  });
});
