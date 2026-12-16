import type { Request, RequestHandler, Response } from "express";
import { randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";
import type { User } from "@prisma/client";
import { prisma } from "./db.js";
import { redis } from "./redis.js";

export const COOKIE = "rz_session";
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

function secret(): string {
  const s = process.env.JWT_SECRET;
  if (!s || s.length < 16) throw new Error("JWT_SECRET must be set (16+ characters)");
  return s;
}

/**
 * A login token. `v` is the member's tokenVersion when it was issued; the id (jti) lets one login be
 * cancelled on sign-out without signing the member out on their other devices.
 */
export function signToken(userId: string, version = 0): string {
  return jwt.sign({ sub: userId, v: version }, secret(), { expiresIn: "30d", jwtid: randomUUID() });
}

/**
 * A short-lived token for the live connection. In production the site and the API are on
 * different domains, so the socket can't rely on the login cookie and sends this instead.
 */
export function signSocketToken(userId: string, version = 0): string {
  return jwt.sign({ sub: userId, use: "socket", v: version }, secret(), { expiresIn: "2m" });
}

/**
 * For photos in the phone apps: an <img> can't send a login header, so photo links carry this instead.
 * It only opens photos (never the rest of the API) and expires in a day.
 */
export function signMediaToken(userId: string, version = 0): string {
  return jwt.sign({ sub: userId, use: "media", v: version }, secret(), { expiresIn: "1d" });
}

type TokenUse = "session" | "socket" | "media";

type Claims = { sub: string; use?: TokenUse; v?: number; jti?: string; exp?: number };

/** The token's contents, or null if it's invalid, expired, or meant for something else. */
function claimsOf(token: string, uses: TokenUse[]): Claims | null {
  try {
    const p = jwt.verify(token, secret()) as Claims;
    return uses.includes(p.use ?? "session") ? p : null;
  } catch {
    return null;
  }
}

/** Returns the user id in a token, or null if it's invalid, expired, or meant for something else. */
export function verifyToken(token: string, uses: TokenUse[] = ["session"]): string | null {
  return claimsOf(token, uses)?.sub ?? null;
}

const revokedKey = (jti: string) => `revoked-token:${jti}`;

/**
 * The member a token belongs to, if it still works: signed by us, not expired, for this use,
 * not signed out, and issued since the member's last "sign out everywhere" (tokenVersion).
 */
export async function userFromToken(token: string, uses: TokenUse[] = ["session"]): Promise<User | null> {
  const c = claimsOf(token, uses);
  if (!c) return null;
  if (c.jti) {
    // If Redis can't answer, carry on: being signed out by a Redis hiccup would be worse.
    const revoked = await redis.exists(revokedKey(c.jti)).catch((err) => (console.error("[auth]", (err as Error).message), 0));
    if (revoked) return null;
  }
  const user = await prisma.user.findUnique({ where: { id: c.sub } });
  return user && (c.v ?? 0) === user.tokenVersion ? user : null;
}

/** Signs out one login. Older tokens without an id are cancelled by signing that member out everywhere. */
export async function revokeToken(token: string) {
  const c = claimsOf(token, ["session"]);
  if (!c) return;
  const ttl = (c.exp ?? 0) - Math.floor(Date.now() / 1000);
  if (c.jti && ttl > 0) await redis.set(revokedKey(c.jti), "1", "EX", ttl);
  else if (!c.jti) await signOutEverywhere(c.sub);
}

/** Every login token this member has stops working. */
export async function signOutEverywhere(userId: string) {
  await prisma.user.updateMany({ where: { id: userId }, data: { tokenVersion: { increment: 1 } } });
}

/** The login token: the cookie on the website, or "Authorization: Bearer …" from the apps. */
export function tokenFrom(req: Request): { token: string; via: "cookie" | "header" } | null {
  const h = req.headers.authorization;
  if (h?.startsWith("Bearer ")) return { token: h.slice(7).trim(), via: "header" };
  const c = req.cookies?.[COOKIE];
  return c ? { token: c, via: "cookie" } : null;
}

/** Reads one cookie from a raw Cookie header (used by Socket.IO, which has no cookie-parser). */
export function readCookie(header: string | undefined, name: string): string | undefined {
  for (const part of (header ?? "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return undefined;
}

export function isProfileComplete(u: {
  firstName: string | null;
  username: string | null;
  birthDate: Date | null;
  gender: unknown;
  interestedIn: unknown;
  adultConfirmedAt: Date | null;
}) {
  return Boolean(u.firstName && u.username && u.birthDate && u.gender && u.interestedIn && u.adultConfirmedAt);
}

export function setSessionCookie(res: Response, user: { id: string; tokenVersion: number }) {
  const token = signToken(user.id, user.tokenVersion);
  res.cookie(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: MAX_AGE_MS,
    path: "/",
  });
}

export function clearSessionCookie(res: Response) {
  res.clearCookie(COOKIE, { path: "/" });
}

export function adminEmails(): string[] {
  return (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

/** Loads the signed-in user into res.locals.user, or answers 401. */
export const requireUser: RequestHandler = async (req, res, next) => {
  const found = tokenFrom(req);
  if (!found) {
    res.status(401).json({ error: "Not signed in" });
    return;
  }
  const user = await userFromToken(found.token);
  if (!user) {
    if (found.via === "cookie") clearSessionCookie(res);
    res.status(401).json({ error: "Not signed in" });
    return;
  }
  res.locals.user = user;
  next();
};

/** Approved, finished profile, 3 photos: the only people who can join rooms and chat. */
export async function isReadyMember(u: Parameters<typeof isProfileComplete>[0] & { id: string; status: string }) {
  if (u.status !== "APPROVED" || !isProfileComplete(u)) return false;
  return (await prisma.photo.count({ where: { userId: u.id } })) >= 3;
}

export const requireMember: RequestHandler = async (_req, res, next) => {
  if (!res.locals.user || !(await isReadyMember(res.locals.user))) {
    res.status(403).json({ error: "Members only" });
    return;
  }
  next();
};

export const requireAdmin: RequestHandler = (_req, res, next) => {
  if (!adminEmails().includes(res.locals.user?.email)) {
    res.status(403).json({ error: "Admins only" });
    return;
  }
  next();
};
