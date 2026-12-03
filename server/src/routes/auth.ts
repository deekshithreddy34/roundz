import { Router } from "express";
import rateLimit from "express-rate-limit";
import { OAuth2Client } from "google-auth-library";
import { z } from "zod";
import { placeKeyOf } from "../nearby.js";
import { prisma } from "../db.js";
import { adminEmails, clearSessionCookie, requireUser, setSessionCookie, signSocketToken } from "../auth.js";
import { listPhotos, photoUrl } from "../photos/service.js";

export const authRouter = Router();

const google = new OAuth2Client();
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false });

/** A short-lived token the browser hands to the live connection. */
authRouter.get("/auth/socket-token", requireUser, (_req, res) => {
  res.set("Cache-Control", "no-store").json({ token: signSocketToken(res.locals.user.id) });
});

/** The client sends the ID token from Google's button; we verify it and start a session. */
authRouter.post("/auth/google", loginLimiter, async (req, res) => {
  const credential = z.string().min(10).safeParse(req.body?.credential);
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!credential.success || !clientId) {
    res.status(400).json({ error: "Missing Google credential" });
    return;
  }

  let payload;
  try {
    const ticket = await google.verifyIdToken({ idToken: credential.data, audience: clientId });
    payload = ticket.getPayload();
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
  setSessionCookie(res, user.id);
  res.json({ ok: true });
});

/** Local testing only: sign in as any email without Google. Off unless DEV_LOGIN=true. */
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
  setSessionCookie(res, user.id);
  res.json({ ok: true });
});

authRouter.post("/auth/logout", (_req, res) => {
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
    bio: u.bio,
    place: u.placeKind && u.placeName ? { kind: u.placeKind, name: u.placeName } : null,
    // Only whether it's saved and when; the coordinates themselves aren't needed by the page.
    locationAt: u.lat != null ? u.locationAt : null,
    gender: u.gender,
    interestedIn: u.interestedIn,
    profileComplete: Boolean(u.adultConfirmedAt && u.gender && u.interestedIn && u.firstName),
    status: u.status,
    isAdmin: adminEmails().includes(u.email),
  });
});

const profileSchema = z.object({
  firstName: z.string().trim().min(1, "Enter your first name").max(40),
  gender: z.enum(["MAN", "WOMAN", "NON_BINARY"], { errorMap: () => ({ message: "Choose your gender" }) }),
  interestedIn: z.enum(["MEN", "WOMEN", "EVERYONE"], { errorMap: () => ({ message: "Choose who you'd like to meet" }) }),
  bio: z.string().trim().max(300, "Keep your bio under 300 characters").optional(),
  confirmAdult: z.literal(true, { errorMap: () => ({ message: "You must be 18 or older" }) }),
});

authRouter.put("/me/profile", requireUser, async (req, res) => {
  const parsed = profileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid input" });
    return;
  }
  const { firstName, gender, interestedIn, bio } = parsed.data;
  await prisma.user.update({
    where: { id: res.locals.user.id },
    data: { firstName, gender, interestedIn, ...(bio !== undefined ? { bio: bio || null } : {}), adultConfirmedAt: res.locals.user.adultConfirmedAt ?? new Date() },
  });
  res.json({ ok: true });
});

const bioSchema = z.object({ bio: z.string().trim().max(300, "Keep your bio under 300 characters") });

/** Change just the bio, from the profile page. */
authRouter.put("/me/bio", requireUser, async (req, res) => {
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
authRouter.put("/me/place", requireUser, async (req, res) => {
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
authRouter.get("/places", requireUser, async (req, res) => {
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

/** Saved from the browser, with the member's permission. Never shown to anyone. */
authRouter.put("/me/location", requireUser, async (req, res) => {
  const parsed = locationSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "That location doesn't look right" });
    return;
  }
  await prisma.user.update({ where: { id: res.locals.user.id }, data: { ...parsed.data, locationAt: new Date() } });
  res.json({ ok: true });
});

authRouter.delete("/me/location", requireUser, async (_req, res) => {
  await prisma.user.update({ where: { id: res.locals.user.id }, data: { lat: null, lng: null, locationAt: null } });
  res.json({ ok: true });
});
