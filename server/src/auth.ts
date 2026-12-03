import type { RequestHandler, Response } from "express";
import jwt from "jsonwebtoken";
import { prisma } from "./db.js";

export const COOKIE = "rz_session";
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

function secret(): string {
  const s = process.env.JWT_SECRET;
  if (!s || s.length < 16) throw new Error("JWT_SECRET must be set (16+ characters)");
  return s;
}

export function signToken(userId: string): string {
  return jwt.sign({ sub: userId }, secret(), { expiresIn: "30d" });
}

/**
 * A short-lived token for the live connection. In production the site and the API are on
 * different domains, so the socket can't rely on the login cookie and sends this instead.
 */
export function signSocketToken(userId: string): string {
  return jwt.sign({ sub: userId, use: "socket" }, secret(), { expiresIn: "2m" });
}

/** Returns the user id in a login token, or null if it's invalid or expired. */
export function verifyToken(token: string): string | null {
  try {
    return (jwt.verify(token, secret()) as { sub: string }).sub;
  } catch {
    return null;
  }
}

/** Reads one cookie from a raw Cookie header (used by Socket.IO, which has no cookie-parser). */
export function readCookie(header: string | undefined, name: string): string | undefined {
  for (const part of (header ?? "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return undefined;
}

export function isProfileComplete(u: { firstName: string | null; gender: unknown; interestedIn: unknown; adultConfirmedAt: Date | null }) {
  return Boolean(u.firstName && u.gender && u.interestedIn && u.adultConfirmedAt);
}

export function setSessionCookie(res: Response, userId: string) {
  const token = signToken(userId);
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
  const token = req.cookies?.[COOKIE];
  if (!token) {
    res.status(401).json({ error: "Not signed in" });
    return;
  }
  const userId = verifyToken(token);
  const user = userId ? await prisma.user.findUnique({ where: { id: userId } }) : null;
  if (!user) {
    clearSessionCookie(res);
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
