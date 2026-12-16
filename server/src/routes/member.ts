import { Router } from "express";
import { z } from "zod";
import { live } from "../live/socket.js";
import { haveMet } from "../safety.js";
import { prisma } from "../db.js";
import { requireMember, requireUser } from "../auth.js";
import { computeState } from "../live/engine.js";
import { currentSession } from "../live/sessions.js";
import { blockedIds, isBlockedBetween } from "../safety.js";
import { photoUrl } from "../photos/service.js";
import { ageOn } from "../identity.js";
import { limitPerMember } from "../limits.js";

export const memberRouter = Router();

const partnerSelect = {
  id: true,
  firstName: true,
  username: true,
  birthDate: true,
  bio: true,
  photos: { orderBy: { position: "asc" as const }, select: { id: true } },
};

/** Matched people can see each other's photos. */
function toPartner(u: { id: string; firstName: string | null; username: string | null; birthDate: Date | null; bio: string | null; photos: { id: string }[] }) {
  return {
    id: u.id,
    firstName: u.firstName,
    username: u.username,
    age: u.birthDate ? ageOn(u.birthDate) : null,
    bio: u.bio,
    photos: u.photos.map((p) => photoUrl(p.id)),
  };
}

memberRouter.use(requireUser, requireMember);

/** Same snapshot the socket sends. Handy for a first paint before the socket connects. */
memberRouter.get("/room/state", async (_req, res) => {
  res.json(await computeState(await currentSession(), res.locals.user.id));
});

memberRouter.get("/matches", async (_req, res) => {
  const me = res.locals.user.id as string;
  const hidden = await blockedIds(me);
  const matches = await prisma.match.findMany({
    where: { OR: [{ userAId: me, userBId: { notIn: hidden } }, { userBId: me, userAId: { notIn: hidden } }] },
    include: {
      userA: { select: partnerSelect },
      userB: { select: partnerSelect },
      messages: { orderBy: { createdAt: "desc" }, take: 1 },
    },
    orderBy: { createdAt: "desc" },
  });
  res.json(
    matches.map((m) => ({
      id: m.id,
      createdAt: m.createdAt,
      partner: toPartner(m.userAId === me ? m.userB : m.userA),
      lastMessage: m.messages[0] ?? null,
    })),
  );
});

memberRouter.get("/matches/:id/messages", async (req, res) => {
  const me = res.locals.user.id as string;
  const match = await prisma.match.findUnique({
    where: { id: req.params.id },
    include: { userA: { select: partnerSelect }, userB: { select: partnerSelect } },
  });
  if (!match || (match.userAId !== me && match.userBId !== me) || (await isBlockedBetween(match.userAId, match.userBId))) {
    res.status(404).json({ error: "Chat not found" });
    return;
  }
  // The newest 500, shown oldest first (it used to be the oldest 500, so new messages went missing).
  const newest = await prisma.message.findMany({
    where: { matchId: match.id },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 500,
  });
  res.json({ partner: toPartner(match.userAId === me ? match.userB : match.userA), messages: newest.reverse() });
});

/* ---------- Safety: block and report ---------- */

const targetSchema = z.object({ userId: z.string().min(1) });

async function block(me: string, other: string) {
  await prisma.block.upsert({
    where: { blockerId_blockedId: { blockerId: me, blockedId: other } },
    create: { blockerId: me, blockedId: other },
    update: {},
  });
  await live.block(me, other).catch(console.error);
}

memberRouter.post("/blocks", limitPerMember("block"), async (req, res) => {
  const me = res.locals.user.id as string;
  const body = targetSchema.safeParse(req.body);
  if (!body.success || body.data.userId === me || !(await haveMet(me, body.data.userId))) {
    res.status(400).json({ error: "You can only block someone you've met" });
    return;
  }
  await block(me, body.data.userId);
  res.json({ ok: true });
});

/** People I've blocked, so I can undo it. */
memberRouter.get("/blocks", async (_req, res) => {
  const rows = await prisma.block.findMany({
    where: { blockerId: res.locals.user.id },
    include: { blocked: { select: { id: true, firstName: true } } },
    orderBy: { createdAt: "desc" },
  });
  res.json(rows.map((r) => ({ id: r.blocked.id, firstName: r.blocked.firstName, blockedAt: r.createdAt })));
});

memberRouter.delete("/blocks/:userId", async (req, res) => {
  await prisma.block.deleteMany({ where: { blockerId: res.locals.user.id, blockedId: String(req.params.userId) } });
  res.json({ ok: true });
});

const reportSchema = z.object({
  userId: z.string().min(1),
  reason: z.enum(["FAKE_PROFILE", "INAPPROPRIATE", "HARASSMENT", "UNDERAGE", "SPAM", "OTHER"], {
    errorMap: () => ({ message: "Choose a reason" }),
  }),
  details: z.string().trim().max(1000, "Keep it under 1000 characters").optional(),
  roundId: z.string().optional(),
  matchId: z.string().optional(),
});

/** Reporting also blocks, so the person who reported never sees them again. */
memberRouter.post("/reports", limitPerMember("report"), async (req, res) => {
  const me = res.locals.user.id as string;
  const body = reportSchema.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.issues[0]?.message ?? "Invalid report" });
    return;
  }
  const { userId, reason, details, roundId, matchId } = body.data;
  if (userId === me || !(await haveMet(me, userId))) {
    res.status(400).json({ error: "You can only report someone you've met" });
    return;
  }
  // Only keep a round or chat reference if it really is between these two.
  const pair = { OR: [{ userAId: me, userBId: userId }, { userAId: userId, userBId: me }] };
  const round = roundId ? await prisma.round.findFirst({ where: { id: roundId, ...pair }, select: { id: true } }) : null;
  const match = matchId ? await prisma.match.findFirst({ where: { id: matchId, ...pair }, select: { id: true } }) : null;
  await prisma.report.create({
    data: { reporterId: me, reportedId: userId, reason, details: details || null, roundId: round?.id, matchId: match?.id },
  });
  await block(me, userId);
  res.status(201).json({ ok: true });
});
