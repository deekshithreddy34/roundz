import { randomUUID } from "node:crypto";
import sharp from "sharp";
import request from "supertest";
import type { Gender, InterestedIn, MemberStatus } from "@prisma/client";
import { createApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { signToken } from "../src/auth.js";
import { clearSessionCache } from "../src/live/sessions.js";
import { defaultTheme } from "../src/themes.js";

export const app = createApp();
export const http = () => request(app);

let n = 0;
type UserOpts = Partial<{
  email: string; firstName: string; gender: Gender; interestedIn: InterestedIn; status: MemberStatus;
  photos: number; bio: string; placeKey: string; placeName: string; lat: number; lng: number; complete: boolean; username: string; birthDate: Date;
}>;

/** A member. Defaults: approved woman who likes men, complete profile, 3 photos. */
export async function makeUser(o: UserOpts = {}) {
  n++;
  const email = o.email ?? `user${n}-${randomUUID().slice(0, 6)}@test.local`;
  const complete = o.complete ?? true;
  const user = await prisma.user.create({
    data: {
      email,
      googleId: `g-${email}`,
      firstName: complete ? (o.firstName ?? `User${n}`) : null,
      gender: complete ? (o.gender ?? "WOMAN") : null,
      interestedIn: complete ? (o.interestedIn ?? "MEN") : null,
      username: complete ? (o.username ?? `user${n}_${randomUUID().slice(0, 6)}`) : null,
      birthDate: complete ? (o.birthDate ?? new Date("2000-01-15")) : null,
      adultConfirmedAt: complete ? new Date() : null,
      status: o.status ?? "APPROVED",
      bio: o.bio,
      placeKind: o.placeKey ? "COLLEGE" : undefined,
      placeName: o.placeName ?? (o.placeKey ? o.placeKey : undefined),
      placeKey: o.placeKey,
      lat: o.lat,
      lng: o.lng,
    },
  });
  const photos = o.photos ?? 3;
  if (photos) {
    await prisma.photo.createMany({
      data: Array.from({ length: photos }, (_, i) => ({ userId: user.id, key: `test/${user.id}/${i}.webp`, position: i })),
    });
  }
  return user;
}

export const makeMan = (o: UserOpts = {}) => makeUser({ gender: "MAN", interestedIn: "WOMEN", ...o });
export const makeAdmin = () => makeUser({ email: "admin@test.local", firstName: "Admin" });

/** Header that signs a request in as this user (the apps' way). */
export const as = (u: { id: string }) => ({ Authorization: `Bearer ${signToken(u.id)}` });
export const cookieFor = (u: { id: string }) => `rz_session=${signToken(u.id)}`;

export async function makeTheme() {
  const { id: _id, ...t } = defaultTheme;
  return prisma.theme.create({ data: { name: "Test theme", tokens: t.tokens, art: t.art, copy: t.copy } });
}

/** A session that is live now and runs for `minutes`. */
export async function liveSession(minutes = 10, ages: { minAge?: number; maxAge?: number } = {}) {
  const theme = await makeTheme();
  const s = await prisma.session.create({ data: { themeId: theme.id, startsAt: new Date(Date.now() - 1000), endsAt: new Date(Date.now() + minutes * 60_000), ...ages } });
  clearSessionCache();
  return s;
}

/** A finished round that ended in a match, so the two have a chat. */
export async function makeMatch(a: { id: string }, b: { id: string }) {
  const s = await liveSession();
  const round = await prisma.round.create({
    data: { sessionId: s.id, roomId: "1", userAId: a.id, userBId: b.id, stage: "DONE", outcome: "MATCH", introEndsAt: new Date() },
  });
  const [userAId, userBId] = [a.id, b.id].sort();
  const match = await prisma.match.create({ data: { userAId: userAId!, userBId: userBId!, roundId: round.id } });
  return { round, match, session: s };
}

/** A real JPEG of the given size. */
export const jpeg = (w = 800, h = 1000) =>
  sharp({ create: { width: w, height: h, channels: 3, background: { r: 200, g: 120, b: 90 } } }).jpeg().toBuffer();

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Waits until fn() is truthy, or fails after `ms`. */
export async function until<T>(fn: () => T | Promise<T>, ms = 5000, what = "condition"): Promise<T> {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > end) throw new Error(`Timed out waiting for ${what}`);
    await sleep(50);
  }
}
