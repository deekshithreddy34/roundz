import { Router } from "express";
import rateLimit from "express-rate-limit";
import { OAuth2Client } from "google-auth-library";
import { z } from "zod";
import { placeKeyOf } from "../nearby.js";
import { prisma } from "../db.js";
import { ageOn, birthDateProblem, formatBirthDate, normalizeUsername, parseBirthDate, usernameProblem } from "../identity.js";
import {
  adminEmails, clearSessionCookie, isProfileComplete, requireUser, revokeToken, setSessionCookie, signMediaToken, signSocketToken, signToken, tokenFrom,
} from "../auth.js";
import { createRemoteJWKSet, jwtVerify } from "jose";
import type { Response } from "express";
import type { User } from "@prisma/client";
import { deleteAccount, keepSuspended } from "../account.js";
import { listPhotos, photoUrl } from "../photos/service.js";
import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import { redis } from "../redis.js";
import { mailer, signInCodeEmail } from "../email.js";
import { limitPerMember, RedisLimitStore, visitorKey } from "../limits.js";

export const authRouter = Router();

const google = new OAuth2Client();
/**
 * Students on one college or office Wi-Fi share one internet address, so a plain "N sign-ins per address" limit
 * locks out everyone after the first few dozen. Instead:
 * - only failed sign-ins (bad or forged tokens) count toward the strict limit; a real Google/Apple sign-in never does;
 * - a much higher ceiling on all sign-ins from one address still stops a flood.
 */
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const tooMany = { error: "Too many sign-in attempts from this network. Please try again in a few minutes." };
// Counts live in Redis, so they hold across restarts. If Redis can't answer, sign-in still works.
const failedLoginLimiter = rateLimit({
  windowMs: LOGIN_WINDOW_MS, limit: 50, skipSuccessfulRequests: true, standardHeaders: true, legacyHeaders: false, message: tooMany,
  keyGenerator: visitorKey, store: new RedisLimitStore("limit:failed-login:"), passOnStoreError: true,
});
// Keyed on req.ip alone, which a caller can't fake (see visitorKey).
const loginFloodLimiter = rateLimit({
  windowMs: LOGIN_WINDOW_MS, limit: 2000, standardHeaders: false, legacyHeaders: false, message: tooMany,
  store: new RedisLimitStore("limit:login-flood:"), passOnStoreError: true,
});

/** A short-lived token the browser hands to the live connection. */
authRouter.get("/auth/socket-token", requireUser, limitPerMember("tokens"), (_req, res) => {
  res.set("Cache-Control", "no-store").json({ token: signSocketToken(res.locals.user.id, res.locals.user.tokenVersion) });
});

/** Web client ID plus the Android/iOS client IDs (GOOGLE_CLIENT_IDS, comma-separated). */
function googleAudiences() {
  return [process.env.GOOGLE_CLIENT_ID, ...(process.env.GOOGLE_CLIENT_IDS ?? "").split(",")]
    .map((s) => s?.trim())
    .filter((s): s is string => Boolean(s));
}

/** Website: sets the login cookie. Apps ({ app: true }): returns the token for the app to keep. */
async function finishLogin(res: Response, found: User, app: boolean) {
  const user = await keepSuspended(found);
  if (app) {
    res.set("Cache-Control", "no-store").json({ ok: true, token: signToken(user.id, user.tokenVersion) });
    return;
  }
  setSessionCookie(res, user);
  res.json({ ok: true });
}

/** Swappable in tests. */
export const googleVerifier = {
  verify: async (idToken: string, audience: string[]) => (await google.verifyIdToken({ idToken, audience })).getPayload(),
};

/** The client sends the ID token from Google's button; we verify it and start a session. */
authRouter.post("/auth/google", loginFloodLimiter, failedLoginLimiter, async (req, res) => {
  const credential = z.string().min(10).safeParse(req.body?.credential);
  const audience = googleAudiences();
  if (!credential.success || !audience.length) {
    res.status(400).json({ error: "Missing Google credential" });
    return;
  }

  let payload;
  try {
    payload = await googleVerifier.verify(credential.data, audience);
  } catch {
    res.status(401).json({ error: "Google sign-in failed" });
    return;
  }
  if (!payload?.sub || !payload.email || !payload.email_verified) {
    res.status(401).json({ error: "Your Google account email isn't verified" });
    return;
  }

  const email = payload.email.toLowerCase();
  const user = await prisma.user.upsert({
    where: { googleId: payload.sub },
    create: { googleId: payload.sub, email, avatarUrl: payload.picture, firstName: payload.given_name },
    update: { email, avatarUrl: payload.picture },
  });
  await finishLogin(res, user, req.body?.app === true);
});

/* Sign in with Apple: the App Store requires it next to Google sign-in. */
const appleKeys = createRemoteJWKSet(new URL("https://appleid.apple.com/auth/keys"));
/** Swappable in tests. */
export const appleVerifier = {
  verify: async (token: string, audience: string[]) =>
    (await jwtVerify(token, appleKeys, { issuer: "https://appleid.apple.com", audience })).payload,
};

authRouter.post("/auth/apple", loginFloodLimiter, failedLoginLimiter, async (req, res) => {
  const body = z
    .object({ identityToken: z.string().min(10), firstName: z.string().trim().max(40).optional(), app: z.boolean().optional() })
    .safeParse(req.body);
  const audience = (process.env.APPLE_CLIENT_IDS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (!body.success || !audience.length) {
    res.status(400).json({ error: "Missing Apple credential" });
    return;
  }
  let claims;
  try {
    claims = await appleVerifier.verify(body.data.identityToken, audience);
  } catch {
    res.status(401).json({ error: "Apple sign-in failed" });
    return;
  }
  const sub = typeof claims.sub === "string" ? claims.sub : null;
  if (!sub) {
    res.status(401).json({ error: "Apple sign-in failed" });
    return;
  }
  const existing = await prisma.user.findFirst({ where: { appleId: sub } });
  if (existing) return finishLogin(res, existing, body.data.app === true);

  // Apple sends the email only the first time, and it may be a private relay address.
  const email = typeof claims.email === "string" ? claims.email.toLowerCase() : null;
  if (!email) {
    res.status(400).json({ error: "Apple didn't share an email. Remove Roundz under Settings > Apple ID > Sign in with Apple, then try again." });
    return;
  }
  if (await prisma.user.findUnique({ where: { email } })) {
    res.status(409).json({ error: "This email already has an account. Sign in with Google instead." });
    return;
  }
  const user = await prisma.user.create({ data: { appleId: sub, email, firstName: body.data.firstName || null } });
  await finishLogin(res, user, body.data.app === true);
});

/** Photo links in the apps carry this short-lived token, since images can't send a login header. */
authRouter.get("/auth/media-token", requireUser, limitPerMember("tokens"), (_req, res) => {
  res.set("Cache-Control", "no-store").json({ token: signMediaToken(res.locals.user.id, res.locals.user.tokenVersion) });
});

/** Deletes the account and everything in it. Required by both app stores. */
authRouter.delete("/me", requireUser, limitPerMember("deleteAccount"), async (req, res) => {
  if (req.body?.confirm !== "DELETE") {
    res.status(400).json({ error: "Type DELETE to confirm" });
    return;
  }
  await deleteAccount(res.locals.user.id);
  clearSessionCookie(res);
  res.json({ ok: true });
});

/** Local testing only: sign in as any email without Google. Off unless DEV_LOGIN=true. */
/* ---------- Email sign-in: a 6-digit code sent to the address, no password. ---------- */

const CODE_TTL_S = 10 * 60;
const CODE_TRIES = 5;
/** Wait this long before sending another code to the same address. */
const RESEND_AFTER_S = 30;
/** At most this many codes to one address per hour, so nobody can flood someone's inbox. */
const CODES_PER_HOUR = 5;

const codeKey = (email: string) => `email-code:${email}`;
const hashCode = (email: string, code: string) => createHash("sha256").update(`${email}:${code}`).digest("hex");
const emailField = z.string().trim().toLowerCase().email().max(254);

/** Step 1: email a code. Answers the same whether or not the address has an account. */
authRouter.post("/auth/email/start", loginFloodLimiter, failedLoginLimiter, async (req, res) => {
  const email = emailField.safeParse(req.body?.email);
  if (!email.success) {
    res.status(400).json({ error: "Enter a valid email address" });
    return;
  }
  const to = email.data;
  if (!(await redis.set(`email-code-wait:${to}`, "1", "EX", RESEND_AFTER_S, "NX"))) {
    res.status(429).json({ error: "We just sent a code. Wait a few seconds before asking for another." });
    return;
  }
  const hourKey = `email-code-hour:${to}`;
  const sent = await redis.incr(hourKey);
  if (sent === 1) await redis.expire(hourKey, 3600);
  if (sent > CODES_PER_HOUR) {
    res.status(429).json({ error: "Too many codes for this email. Try again in an hour." });
    return;
  }

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await redis.set(codeKey(to), JSON.stringify({ hash: hashCode(to, code), tries: 0 }), "EX", CODE_TTL_S);
  try {
    await mailer.send(signInCodeEmail(to, code));
  } catch (err) {
    console.error("[email] sending the sign-in code failed:", (err as Error).message);
    await redis.del(codeKey(to), `email-code-wait:${to}`);
    res.status(502).json({ error: "We couldn't send the email just now. Try again, or continue with Google." });
    return;
  }
  res.json({ ok: true });
});

/** Step 2: trade the code for a login. A new address becomes a new member; an existing one signs in. */
authRouter.post("/auth/email/verify", loginFloodLimiter, failedLoginLimiter, async (req, res) => {
  const body = z.object({ email: emailField, code: z.string().trim().regex(/^\d{6}$/), app: z.boolean().optional() }).safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: "Enter the 6-digit code from the email" });
    return;
  }
  const { email, code } = body.data;
  const raw = await redis.get(codeKey(email));
  if (!raw) {
    res.status(400).json({ error: "That code has expired. Ask for a new one." });
    return;
  }
  const saved = JSON.parse(raw) as { hash: string; tries: number };
  const ok = timingSafeEqual(Buffer.from(saved.hash, "hex"), Buffer.from(hashCode(email, code), "hex"));
  if (!ok) {
    const tries = saved.tries + 1;
    if (tries >= CODE_TRIES) {
      await redis.del(codeKey(email));
      res.status(401).json({ error: "Too many wrong codes. Ask for a new one." });
    } else {
      await redis.set(codeKey(email), JSON.stringify({ ...saved, tries }), "KEEPTTL");
      res.status(401).json({ error: "That code isn't right. Check the email and try again." });
    }
    return;
  }
  await redis.del(codeKey(email));
  // Owning the inbox proves it's them, so this also signs in someone who joined with Google using the same email.
  const user = await prisma.user.upsert({ where: { email }, create: { email }, update: {} });
  await finishLogin(res, user, body.data.app === true);
});

authRouter.post("/auth/dev", async (req, res) => {
  if (process.env.DEV_LOGIN !== "true" || process.env.NODE_ENV === "production") {
    res.status(404).end();
    return;
  }
  const email = z.string().email().safeParse(req.body?.email?.toLowerCase());
  if (!email.success) {
    res.status(400).json({ error: "Enter an email" });
    return;
  }
  const user = await prisma.user.upsert({
    where: { email: email.data },
    create: { googleId: `dev:${email.data}`, email: email.data },
    update: {},
  });
  await finishLogin(res, user, req.body?.app === true);
});

/** Ends this login for good, not just in this browser: the token itself stops working. */
authRouter.post("/auth/logout", async (req, res) => {
  const found = tokenFrom(req);
  if (found) await revokeToken(found.token).catch(console.error);
  clearSessionCookie(res);
  res.json({ ok: true });
});

authRouter.get("/me", requireUser, async (_req, res) => {
  const u = res.locals.user;
  const photos = (await listPhotos(u.id)).map((p) => ({ id: p.id, url: photoUrl(p.id) }));
  res.json({
    photos,
    reviewNote: u.status === "CHANGES_REQUESTED" ? u.reviewNote : null,
    id: u.id,
    email: u.email,
    avatarUrl: u.avatarUrl,
    firstName: u.firstName,
    username: u.username,
    birthDate: u.birthDate ? formatBirthDate(u.birthDate) : null,
    age: u.birthDate ? ageOn(u.birthDate) : null,
    bio: u.bio,
    place: u.placeKind && u.placeName ? { kind: u.placeKind, name: u.placeName } : null,
    // Only whether it's saved and when; the coordinates themselves aren't needed by the page.
    locationAt: u.lat != null ? u.locationAt : null,
    gender: u.gender,
    interestedIn: u.interestedIn,
    profileComplete: isProfileComplete(u),
    status: u.status,
    isAdmin: adminEmails().includes(u.email),
  });
});

const profileSchema = z.object({
  firstName: z.string().trim().min(1, "Enter your first name").max(40),
  gender: z.enum(["MAN", "WOMAN", "NON_BINARY"], { errorMap: () => ({ message: "Choose your gender" }) }),
  interestedIn: z.enum(["MEN", "WOMEN", "EVERYONE"], { errorMap: () => ({ message: "Choose who you'd like to meet" }) }),
  username: z.string({ required_error: "Choose a username" }).transform(normalizeUsername),
  birthDate: z.string({ required_error: "Enter your date of birth" }).trim().min(1, "Enter your date of birth"),
  bio: z.string().trim().max(300, "Keep your bio under 300 characters").optional(),
});

authRouter.put("/me/profile", requireUser, limitPerMember("profile"), async (req, res) => {
  const parsed = profileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid input" });
    return;
  }
  const { firstName, gender, interestedIn, bio, username } = parsed.data;
  const nameProblem = usernameProblem(username);
  if (nameProblem) {
    res.status(400).json({ error: nameProblem });
    return;
  }
  const birthDate = parseBirthDate(parsed.data.birthDate);
  const dobProblem = birthDate ? birthDateProblem(birthDate) : "Enter a real date of birth";
  if (!birthDate || dobProblem) {
    res.status(400).json({ error: dobProblem });
    return;
  }
  try {
    await prisma.user.update({
      where: { id: res.locals.user.id },
      data: {
        firstName, username, birthDate, gender, interestedIn,
        ...(bio !== undefined ? { bio: bio || null } : {}),
        adultConfirmedAt: res.locals.user.adultConfirmedAt ?? new Date(),
      },
    });
  } catch (err) {
    if (isUniqueClash(err)) {
      res.status(409).json({ error: "That username is taken" });
      return;
    }
    throw err;
  }
  res.json({ ok: true });
});

/** Live check while someone types a username. */
authRouter.get("/me/username-check", requireUser, limitPerMember("usernameCheck"), async (req, res) => {
  const name = normalizeUsername(String(req.query.name ?? ""));
  const problem = usernameProblem(name);
  if (problem) {
    res.json({ username: name, available: false, error: problem });
    return;
  }
  const owner = await prisma.user.findUnique({ where: { username: name }, select: { id: true } });
  const available = !owner || owner.id === res.locals.user.id;
  res.json({ username: name, available, error: available ? null : "That username is taken" });
});

/** Prisma's "unique constraint failed" error. */
function isUniqueClash(err: unknown) {
  return typeof err === "object" && err !== null && (err as { code?: string }).code === "P2002";
}

const bioSchema = z.object({ bio: z.string().trim().max(300, "Keep your bio under 300 characters") });

/** Change just the bio, from the profile page. */
authRouter.put("/me/bio", requireUser, limitPerMember("profile"), async (req, res) => {
  const parsed = bioSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid input" });
    return;
  }
  await prisma.user.update({ where: { id: res.locals.user.id }, data: { bio: parsed.data.bio || null } });
  res.json({ ok: true });
});

const placeSchema = z.union([
  z.object({ kind: z.enum(["COLLEGE", "WORK", "HANGOUT"]), name: z.string().trim().min(2, "Enter the place's name").max(80) }),
  z.object({ kind: z.null() }),
]);

/** Where you spend your days. People from the same place are paired first. */
authRouter.put("/me/place", requireUser, limitPerMember("profile"), async (req, res) => {
  const parsed = placeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid place" });
    return;
  }
  const p = parsed.data;
  if (p.kind) {
    // Reuse the spelling the first person used, so one place shows one way.
    const existing = await prisma.user.findFirst({ where: { placeKey: placeKeyOf(p.name), placeKind: p.kind }, select: { placeName: true }, orderBy: { createdAt: "asc" } });
    if (existing?.placeName) p.name = existing.placeName;
  }
  await prisma.user.update({
    where: { id: res.locals.user.id },
    data: p.kind
      ? { placeKind: p.kind, placeName: p.name.replace(/\s+/g, " "), placeKey: placeKeyOf(p.name) }
      : { placeKind: null, placeName: null, placeKey: null },
  });
  res.json({ ok: true });
});

/** Names other members already use, so the same place is spelled the same way. */
authRouter.get("/places", requireUser, limitPerMember("places"), async (req, res) => {
  const kind = z.enum(["COLLEGE", "WORK", "HANGOUT"]).safeParse(req.query.kind);
  const q = typeof req.query.q === "string" ? placeKeyOf(req.query.q).slice(0, 40) : "";
  if (!kind.success || q.length < 2) {
    res.json([]);
    return;
  }
  const rows = await prisma.user.groupBy({
    by: ["placeName"],
    where: { placeKind: kind.data, placeKey: { contains: q }, status: "APPROVED" },
    _count: { _all: true },
    orderBy: { _count: { placeName: "desc" } },
    take: 8,
  });
  res.json(rows.map((r) => r.placeName).filter(Boolean));
});

const locationSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

/** Location saves allowed per member per hour. Real use is one save now and then. */
export const LOCATION_SAVES_PER_HOUR = 10;

/** Rounded to 2 decimal places (about 1 km). Pairing and the distance label never need more. */
export const roundCoord = (v: number) => Math.round(v * 100) / 100;

/** Saved from the browser, with the member's permission. Never shown to anyone. */
authRouter.put("/me/location", requireUser, async (req, res) => {
  const parsed = locationSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "That location doesn't look right" });
    return;
  }
  const key = `location-saves:${res.locals.user.id}`;
  const saves = await redis.incr(key);
  if (saves === 1) await redis.expire(key, 3600);
  if (saves > LOCATION_SAVES_PER_HOUR) {
    res.status(429).json({ error: "You've updated your location a lot just now. Try again later." });
    return;
  }
  await prisma.user.update({
    where: { id: res.locals.user.id },
    data: { lat: roundCoord(parsed.data.lat), lng: roundCoord(parsed.data.lng), locationAt: new Date() },
  });
  res.json({ ok: true });
});

authRouter.delete("/me/location", requireUser, async (_req, res) => {
  await prisma.user.update({ where: { id: res.locals.user.id }, data: { lat: null, lng: null, locationAt: null } });
  res.json({ ok: true });
});
