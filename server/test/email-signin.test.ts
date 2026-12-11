import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "../src/db.js";
import { verifyToken } from "../src/auth.js";
import { mailer } from "../src/email.js";
import { http, makeUser } from "./helpers.js";

let sent: { to: string; subject: string; text: string }[] = [];
beforeEach(() => {
  sent = [];
  vi.spyOn(mailer, "send").mockImplementation(async (m) => void sent.push(m));
});
afterEach(() => vi.restoreAllMocks());

let ip = 0;
// Each test gets its own address, so the sign-in limits of one test don't leak into another.
const client = () => {
  const addr = `192.0.2.${++ip}`;
  return {
    start: (email: string) => http().post("/api/auth/email/start").set("X-Forwarded-For", addr).send({ email }),
    verify: (body: object) => http().post("/api/auth/email/verify").set("X-Forwarded-For", addr).send(body),
  };
};
const codeIn = (i = sent.length - 1) => sent[i]!.text.match(/\d{6}/)![0];

describe("email sign-in", () => {
  it("emails a 6-digit code, and the code signs a new person up with the login cookie", async () => {
    const c = client();
    expect((await c.start(" Priya@Example.com ")).body).toEqual({ ok: true });
    expect(sent).toHaveLength(1);
    expect(sent[0]!.to).toBe("priya@example.com");
    expect(sent[0]!.subject).toMatch(/^\d{6} is your Roundz sign-in code$/);

    const res = await c.verify({ email: "priya@example.com", code: codeIn() });
    expect(res.status).toBe(200);
    expect(res.headers["set-cookie"]?.[0]).toMatch(/rz_session=.+HttpOnly/);
    const u = await prisma.user.findUnique({ where: { email: "priya@example.com" } });
    expect(u?.status).toBe("PENDING");
    expect(u?.googleId).toBeNull();
  });

  it("gives the phone apps a token instead of a cookie", async () => {
    const c = client();
    await c.start("app@example.com");
    const res = await c.verify({ email: "app@example.com", code: codeIn(), app: true });
    expect(res.headers["set-cookie"]).toBeUndefined();
    expect(verifyToken(res.body.token)).toBeTruthy();
  });

  it("signs in the existing member who joined with Google using the same email", async () => {
    const existing = await makeUser({ email: "asha@gmail.com" });
    const c = client();
    await c.start("ASHA@gmail.com");
    const res = await c.verify({ email: "asha@gmail.com", code: codeIn(), app: true });
    expect(verifyToken(res.body.token)).toBe(existing.id);
    expect(await prisma.user.count()).toBe(1);
  });

  it("refuses a wrong code, and a code can only be used once", async () => {
    const c = client();
    await c.start("once@example.com");
    const code = codeIn();
    const wrong = code === "000000" ? "111111" : "000000";
    const bad = await c.verify({ email: "once@example.com", code: wrong });
    expect(bad.status).toBe(401);
    expect(bad.body.error).toMatch(/isn't right/);
    expect((await c.verify({ email: "once@example.com", code })).status).toBe(200);
    expect((await c.verify({ email: "once@example.com", code })).body.error).toMatch(/expired/);
  });

  it("throws the code away after 5 wrong tries, so it can't be guessed", async () => {
    const c = client();
    await c.start("guess@example.com");
    const code = codeIn();
    const wrong = code === "000000" ? "111111" : "000000";
    for (let i = 0; i < 4; i++) expect((await c.verify({ email: "guess@example.com", code: wrong })).body.error).toMatch(/isn't right/);
    expect((await c.verify({ email: "guess@example.com", code: wrong })).body.error).toMatch(/Too many wrong codes/);
    expect((await c.verify({ email: "guess@example.com", code })).body.error).toMatch(/expired/);
  });

  it("doesn't let anyone flood an inbox with codes", async () => {
    const c = client();
    await c.start("busy@example.com");
    const again = await c.start("busy@example.com");
    expect(again.status).toBe(429);
    expect(sent).toHaveLength(1);
  });

  it("says so when the email can't be sent, and the address can try again right away", async () => {
    vi.spyOn(mailer, "send").mockRejectedValueOnce(new Error("smtp down"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const c = client();
    const res = await c.start("down@example.com");
    expect(res.status).toBe(502);
    expect(res.body.error).toMatch(/couldn't send the email/);
    expect((await c.start("down@example.com")).status).toBe(200);
  });

  it("rejects a bad email address or a code that isn't 6 digits", async () => {
    const c = client();
    expect((await c.start("not-an-email")).status).toBe(400);
    expect((await c.verify({ email: "x@example.com", code: "12ab" })).status).toBe(400);
  });
});
